(function(){const A=globalThis.AGRI,BY=A.BY;
// ===== プレイヤー間の取引(双方の承認が必要) =====
// m.deals: {id,kind,from,to,side('sell'|'buy'=申込者の立場),turn,state,price,...}
// 状態: open(申込中) → done(成立・即時履行) / active(納品契約・貸出の履行待ち) / declined / cancelled / expired / failed
// 資金の二重使用を防ぐため、代金は承諾の瞬間にサーバーが検証して即時に移す(納品契約は買い手の代金を預かる)。物品も承諾の瞬間に再検証して移す。
const ok=(msg,o)=>Object.assign({ok:true,msg},o||{}),ng=msg=>({ok:false,msg});
const KINDS=['produce','forward','land','machine','input','stock'];
A.DEAL_KINDS=KINDS;A.DEAL_NAMES={produce:'農産物(保管分)の売買',forward:'将来の納品契約',land:'農地の売買・賃借',machine:'農機の貸し借り',input:'資材の売買',stock:'株式の直接取引'};
const MAXOPEN=6,MAXACTIVE=4;
const R1=x=>Math.round(x*10)/10;
const seller=(m,d)=>m.players[d.side==='sell'?d.from:d.to],buyer=(m,d)=>m.players[d.side==='sell'?d.to:d.from];
const nm=p=>p.name;
const lotsOf=(p,crop)=>p.inv.filter(l=>l.c===crop&&l.t>1e-9);
const fieldsOf=(p,landId)=>p.fields.filter(f=>f.landId===landId);
// 申込みの正規化(受け取った値のうち使うものだけ)
A.dealNormalize=function(raw){const d={kind:String(raw.kind||''),side:raw.side==='buy'?'buy':'sell',price:Math.round(+raw.price)};
 if(raw.msg)d.note=String(raw.msg).slice(0,40);
 switch(d.kind){case 'produce':d.crop=String(raw.crop||'');d.t=R1(+raw.t);break;
  case 'forward':d.crop=String(raw.crop||'');d.t=R1(+raw.t);d.due=Math.floor(+raw.due);break;
  case 'land':d.landId=String(raw.landId||'');d.mode=raw.mode==='lease'?'lease':'sell';d.years=raw.years===2?2:1;break;
  case 'machine':d.card=String(raw.card||'');d.turns=Math.floor(+raw.turns);break;
  case 'input':d.card=String(raw.card||'');d.n=Math.floor(+raw.n);break;
  case 'stock':d.firm=String(raw.firm||'');d.q=Math.floor(+raw.q);break}
 return d};
function common(m,d){
 if(!KINDS.includes(d.kind))return '取引の種類が不正です';
 if(m.phase!=='plan'||m.done)return '今は取引できません';
 const a=m.players[d.from],b=m.players[d.to];if(!a||!b||a===b)return '相手が不正です';if(a.bankrupt||b.bankrupt)return '破綻した経営者とは取引できません';
 if(!Number.isFinite(d.price)||d.price<1||d.price>200000)return '代金は1〜200,000万円で指定します';return null}
const CHK={
 produce(m,d,L){const c=BY[d.crop];if(!c||c.category!=='crop')return '作物が不正です';if(!(d.t>=.1&&d.t<=500))return '数量は0.1〜500tです';if(L<1)return null;
  const s=seller(m,d),have=lotsOf(s,d.crop).reduce((x,l)=>x+l.t,0);if(have+1e-9<d.t)return '売り手の保管分が足りません(保管している産物のみ売買できます。収穫予定分は「納品契約」を使います)';return null},
 forward(m,d,L){const c=BY[d.crop];if(!c||c.category!=='crop')return '作物が不正です';if(!(d.t>=.1&&d.t<=500))return '数量は0.1〜500tです';
  if(!Number.isInteger(d.due)||d.due<m.turn||d.due>=m.years*4)return '納品の季が範囲外です';if(L<1)return null;
  const s=seller(m,d);if((m.deals||[]).filter(x=>x.state==='active'&&x.kind==='forward'&&seller(m,x)===s).length>=MAXACTIVE)return '納品契約は同時に'+MAXACTIVE+'件までです';return null},
 land(m,d,L){const s=seller(m,d),b=buyer(m,d),card=BY[d.landId];if(!card||card.category!=='land')return '農地が不正です';if(d.mode==='lease'&&(Math.floor(m.turn/4)+d.years)*4>m.years*4)return '賃借期間が試合の終わりを超えます';if(L<1)return null;const fs=fieldsOf(s,d.landId);
  if(!fs.length)return '売り手がその農地を持っていません';if(fs.some(f=>!f.owned||f.lessor!=null))return '自己所有の農地のみ取引できます';if(fs.some(f=>f.crop||f.building))return '作付け中・建設中の農地は取引できません';
  if(s.fields.length-fs.length<1)return '売り手は最低1haを残す必要があります';if(L<2)return null;if(b.fields.length+fs.length>A.cap(m,b,'ha'))return '買い手の農地が'+A.cap(m,b,'ha')+'haを超えます';
  if((m.deals||[]).some(x=>x.state==='active'&&x.kind==='land'&&x.landId===d.landId&&x.lender===s.id))return 'この農地はすでに貸出し中です';
  return null},
 machine(m,d,L){const s=seller(m,d),b=buyer(m,d);const dc=BY[d.card];if(!dc||dc.category!=='equipment'||/^M01[1-4]$/.test(d.card))return '設備が不正です';if(!(d.turns>=1&&d.turns<=4))return '貸出し期間は1〜4季です';
  if(d.turns+m.turn>m.years*4)return '貸出し期間が試合の終わりを超えます';if(L<1)return null;const x=s.machines.find(y=>y.id===d.card);if(!x)return '売り手がその設備を持っていません';if(x.lessor!=null)return '借りている設備は貸せません';
  if(L<2)return null;if(b.machines.some(y=>y.id===d.card))return '買い手はすでに同じ設備を持っています';return null},
 input(m,d,L){const it=BY[d.card];if(!it||it.category!=='input')return '資材が不正です';if(!(d.n>=1&&d.n<=40))return '数量は1〜40個です';if(L<1)return null;const s=seller(m,d),b=buyer(m,d);
  if(((s.mat||{})[d.card]||0)<d.n)return '売り手の買い置きが足りません(資材は買い置きできます)';if(L<2)return null;if(((b.mat||{})[d.card]||0)+d.n>40)return '買い手の買い置きが上限(40個)を超えます';return null},
 stock(m,d,L){const s=seller(m,d),b=buyer(m,d),fm=m.stocks.find(x=>x.id===d.firm);if(!fm)return '会社が不正です';if(!Number.isInteger(d.q)||d.q<=0||d.q%100)return '100株単位で指定します';if(L<1)return null;
  if((s.stocks[d.firm]||0)<d.q)return '売り手の保有数が足りません';if(fm.owner===s.id)return '経営権を持つ側からは売れません';
  if(m.orders.some(o=>o.pid===s.id&&o.firm===d.firm&&o.q<0))return '売り手に同じ会社の売り注文があります';
  if(L<2)return null;if((b.stocks[d.firm]||0)+d.q>50000)return '経営権が動く取引はできません(市場で行ってください)';return null}};
// 承諾時の検証: 共通+種類別+買い手の資金
A.dealCheck=function(m,d){let e=common(m,d);if(e)return e;e=CHK[d.kind](m,d,2);if(e)return e;if(buyer(m,d).cash<d.price)return '買い手の資金が足りません';return null};
function pay(m,d){const s=seller(m,d),b=buyer(m,d);b.cash-=d.price;b.annual-=d.price;b.stats.cost+=d.price;s.cash+=d.price;s.annual+=d.price;s.stats.rev+=d.price}
const APPLY={
 produce(m,d){const s=seller(m,d),b=buyer(m,d);let need=d.t;for(const l of lotsOf(s,d.crop)){if(need<=1e-9)break;const t=Math.min(l.t,need);b.inv.push(Object.assign({},l,{t}));l.t-=t;need-=t}s.inv=s.inv.filter(l=>l.t>1e-9);pay(m,d);d.state='done'},
 forward(m,d){const b=buyer(m,d);b.cash-=d.price;b.annual-=d.price;d.escrow=d.price;d.state='active'},
 land(m,d){const s=seller(m,d),b=buyer(m,d),fs=fieldsOf(s,d.landId);s.fields=s.fields.filter(f=>f.landId!==d.landId);
  if(d.mode==='sell'){fs.forEach(f=>{f.owned=true;f.lease=null;delete f.rent});d.state='done'}
  else{const back=(Math.floor(m.turn/4)+d.years)*4;fs.forEach(f=>{f.owned=false;f.lease=back;f.rent=0;f.lessor=s.id});d.lender=s.id;d.back=back;d.state='active'}
  b.fields.push(...fs);pay(m,d)},
 machine(m,d){const s=seller(m,d),b=buyer(m,d),i=s.machines.findIndex(y=>y.id===d.card),x=s.machines.splice(i,1)[0];x.lessor=s.id;x.back=m.turn+d.turns;b.machines.push(x);d.lender=s.id;d.back=x.back;pay(m,d);d.state='active'},
 input(m,d){const s=seller(m,d),b=buyer(m,d);s.mat[d.card]-=d.n;b.mat=b.mat||{};b.mat[d.card]=(b.mat[d.card]||0)+d.n;pay(m,d);d.state='done'},
 stock(m,d){const s=seller(m,d),b=buyer(m,d);s.stocks[d.firm]-=d.q;b.stocks[d.firm]=(b.stocks[d.firm]||0)+d.q;
  const sb=(s.sb=s.sb||{})[d.firm]=(s.sb[d.firm]||{q:0,c:0}),part=sb.q?sb.c*(d.q/sb.q):0;sb.c-=part;sb.q-=d.q;const gain=d.price-part;s.stats.stockReal=(s.stats.stockReal||0)+gain;
  const bb=(b.sb=b.sb||{})[d.firm]=(b.sb[d.firm]||{q:0,c:0});bb.q+=d.q;bb.c+=d.price;s.cash+=d.price;s.annual+=gain;b.cash-=d.price;d.state='done'}};
const desc=d=>({produce:()=>BY[d.crop].name+' '+d.t+'t',forward:()=>BY[d.crop].name+' '+d.t+'t を第'+(d.due+1)+'季に納品',land:()=>(BY[d.landId]?BY[d.landId].name:'農地')+(d.mode==='lease'?'を'+d.years+'年賃借':'の売買'),
 machine:()=>(BY[d.card]?BY[d.card].name:'設備')+'を'+d.turns+'季貸出し',input:()=>(BY[d.card]?BY[d.card].name:'資材')+' '+d.n+'個',stock:()=>((m0(d)||{}).name||'')+'株 '+d.q+'株'}[d.kind]());
let m0=()=>null;A.dealDesc=function(m,d){m0=()=>m.stocks.find(x=>x.id===d.firm);return desc(d)};
A.dealPropose=function(m,from,to,raw){const d=A.dealNormalize(raw);d.from=from;d.to=to;d.turn=m.turn;
 m.deals=m.deals||[];const e=common(m,d)||(CHK[d.kind]&&CHK[d.kind](m,d,d.side==='sell'?1:0));if(e)return ng(e);
 if(m.players[from].ready)return ng('行動確定後は申し込めません');
 if(m.deals.filter(x=>x.state==='open'&&x.from===from).length>=MAXOPEN)return ng('申込み中の取引は'+MAXOPEN+'件までです');
 d.id=(m.dealSeq=(m.dealSeq||0)+1);d.state='open';m.deals.push(d);return ok('申し込みました',{id:d.id})};
A.dealRespond=function(m,pid,id,accept){const d=(m.deals||[]).find(x=>x.id===id);if(!d)return ng('取引が見つかりません');
 if(d.state!=='open')return ng('この取引は'+({done:'成立済み',active:'成立済み',declined:'断られ',cancelled:'取り消され',expired:'期限切れ',failed:'不成立'}[d.state]||'終了')+'です');
 if(d.to!==pid)return ng('この申込みの相手ではありません');
 if(d.turn!==m.turn){d.state='expired';return ng('期限切れです')}
 if(!accept){d.state='declined';return ok('断りました')}
 if(m.players[pid].ready||m.players[d.from].ready){d.state='failed';return ng('どちらかが行動確定済みのため成立しません')}
 const e=A.dealCheck(m,d);if(e){d.state='failed';d.why=e;return ng('成立しませんでした。資金・保有物・上限などの条件を満たしていません(相手の非公開情報は表示しません)')}
 APPLY[d.kind](m,d);d.t1=m.turn;
 const who=m.players,line=(p,o)=>A.logp(p,m.turn,'取引成立: '+o);
 line(who[d.from],A.dealDesc(m,d)+'('+who[d.to].name+'と・'+d.price+'万円)');line(who[d.to],A.dealDesc(m,d)+'('+who[d.from].name+'と・'+d.price+'万円)');
 return ok('取引が成立しました',{id:d.id})};
A.dealCancel=function(m,pid,id){const d=(m.deals||[]).find(x=>x.id===id&&x.from===pid&&x.state==='open');if(!d)return ng('取り消せる申込みがありません');d.state='cancelled';return ok('取り消しました')};
A.dealVoidFor=function(m,pid){for(const d of m.deals||[])if(d.state==='open'&&(d.from===pid))d.state='cancelled'};
// 将来の納品契約の決済(resolve: 販売の直前)。履行された分だけ売り手へ、残りは買い手へ返金。不足分は売り手が違約金(不足分代金の15%)を支払う。
A.dealSettle=function(m,lots,alive){for(const d of m.deals||[]){if(d.state!=='active'||d.kind!=='forward'||d.due!==m.turn)continue;
  const s=seller(m,d),b=buyer(m,d);let need=d.t,del=0;const L=lots[s.id]||[];const toB=(lots[b.id]=lots[b.id]||[]);
  if(alive.includes(s))for(const l of L){if(need<=1e-9)break;if(l.c!==d.crop||l.t<=1e-9)continue;const t=Math.min(l.t,need);toB.push(Object.assign({},l,{t}));l.t-=t;need-=t;del+=t}
  const paid=d.escrow*del/d.t,rest=d.escrow-paid;let pen=0;if(need>1e-6)pen=Math.min(Math.max(0,s.cash),rest*.15);
  s.cash+=paid-pen;s.annual+=paid-pen;s.stats.rev+=paid;b.cash+=rest+pen;b.annual+=rest+pen;if(rest+pen>0)b.stats.cost-=0;
  A.logp(s,m.turn,'納品契約: '+BY[d.crop].name+' '+del.toFixed(1)+'t を'+b.name+'へ納品'+(need>1e-6?'(不足'+need.toFixed(1)+'t・違約金'+pen.toFixed(0)+'万円)':'')+' 受取'+(paid-pen).toFixed(0)+'万円');
  A.logp(b,m.turn,'納品契約: '+BY[d.crop].name+' '+del.toFixed(1)+'t を'+s.name+'から受取'+(need>1e-6?'(不足'+need.toFixed(1)+'t・返金'+(rest+pen).toFixed(0)+'万円)':''));
  d.delivered=R1(del);d.state='done';d.escrow=0}};
// ターン送り後: 期限切れの申込みの整理、貸した設備の返却
A.dealReturn=function(m){for(const d of m.deals||[]){if(d.state==='open')d.state='expired'}
 for(const p of m.players){const back=p.machines.filter(x=>x.lessor!=null&&x.back<=m.turn);if(!back.length)continue;
  p.machines=p.machines.filter(x=>!back.includes(x));for(const x of back){const o=m.players[x.lessor];delete x.lessor;delete x.back;if(o&&!o.bankrupt&&!o.machines.some(y=>y.id===x.id))o.machines.push(x)}}
 for(const d of m.deals||[])if(d.state==='active'&&d.kind==='machine'&&d.back<=m.turn)d.state='done';
 m.deals=(m.deals||[]).filter(d=>d.state==='open'||d.state==='active'||m.turn-(d.t1!=null?d.t1:d.turn)<8)};
// 賃借した農地を持ち主へ戻す(年初)
A.dealLandBack=function(m,p,landId){const fs=p.fields.filter(f=>f.landId===landId),lid=fs[0].lessor,o=m.players[lid];p.fields=p.fields.filter(f=>f.landId!==landId);
 if(o&&!o.bankrupt&&o.fields.length+fs.length<=A.cap(m,o,'ha'))fs.forEach(f=>{delete f.lessor;f.owned=true;f.lease=null;delete f.rent;o.fields.push(f)});
 for(const d of m.deals||[])if(d.state==='active'&&d.kind==='land'&&d.landId===landId&&d.lender===lid)d.state='done';
 A.logp(p,m.turn,'借りていた農地を'+(o?o.name:'持ち主')+'へ返しました')};
})();
