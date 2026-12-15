(function(){'use strict';
// ================================================================
// 長期モード「10億円への挑戦」「自由経営」のスケール層。
//  - m.mode が無い従来の3年/5年モードでは一切作用しない(tests/classic_hash.js で証明)。
//  - プレイヤーもBOTも同じ行動API(A.act)・同じ規則を使う。戦略別の隠し補正は無い。
// ================================================================
const A=globalThis.AGRI,BY=A.BY,T=A.T,AC=A.ACT,clamp=A.clamp,cidx=A.cidx,ok=A.ok,ng=A.ng;
A.CAPYEARS=250; // 安全上限(実質無制限。1,000季)
A.MODES={challenge:'10億円への挑戦',free:'自由経営'};
A.DIVS={agri:'農業王',asset:'資産王',profit:'利益王',group:'企業王'};
A.DIVDESC={agri:'年間農業売上(直近4季)',asset:'純資産',profit:'累計純利益(税引後)',group:'グループ年間売上(直近4季)'};
A.GOALS=[1e5,1e6,1e7]; // 10億円/100億円/1,000億円(万円)
// ---- 規模拡大用の農地区画(テンプレート。無限供給。購入すると個別の区画IDになる) ----
const PPH=[520,490,460,440],TIERS=[5,10,20,40],TDIS=[1,.97,.94,.9];
const REFF=[{rice_yield_pct:8},{heat_damage_pct:-20},{greenhouse_yield_pct:5},{direct_price_pct:8}];
A.XLANDS=[];
A.REGIONS.forEach((rg,r)=>TIERS.forEach((ha,t)=>{const c={id:'LX'+r+t,name:rg+' '+ha+'ha区画',category:'land',area_ha:ha,price:Math.round(ha*PPH[r]*TDIS[t]),region:rg,acquisition:'normal',annual_rent:null,effects:Object.assign({},REFF[r]),tmpl:true,desc:'規模拡大用の区画(長期モードのみ)'};A.XLANDS.push(c);BY[c.id]=c}));
A.regInst=function(id,t){if(!BY[id])BY[id]=Object.assign({},t,{id,tmpl:false,inst:true,tid:t.id});return BY[id]};
// ---- 上限・規模 ----
A.fleet=(m,p)=>m.mode?Math.max(1,Math.ceil(p.fields.length/30)):1; // 30haごとに機械が1セット必要
A.cap=function(m,p,k){if(!m.mode)return k==='ha'?30:k==='staff'?12:14;const ha=p.fields.length;
 return k==='ha'?5000:k==='staff'?Math.max(12,Math.ceil(ha*1.2)):Math.max(14,Math.ceil(ha*.6))};
A.limOf=function(m,p,id){const ha=p.fields.length;
 if(!m.mode)return {L002:2,L006:1,L010:1,L007:2,L008:2}[id]||0;
 return {L002:2,L006:Math.max(1,Math.ceil(ha/10)),L010:Math.max(1,Math.ceil(ha/40)),L007:Math.max(2,Math.ceil(ha/15)),L008:Math.max(2,Math.ceil(ha/15))}[id]||0};
A.houseCond=function(m,f){const age=(m.turn-(f.hage||0))/4,over=Math.max(0,age-T.HLIFE);return Math.max(.3,1-.1*over)};
// ---- 初期化 ----
A.longInit=function(m){
 m.landMult=1;m.lsc=1;m.lxn=0;m.chRes=null;
 for(const t of A.XLANDS)if(!m.market.landAvail.includes(t.id))m.market.landAvail.push(t.id);
 for(const p of m.players){p.led={h:[],closed:0};p.ach={};p.tl={agri:0,biz:0};p.sp={};p.rc={r:0,n:0}}};
// ---- 指標(部門ごとの達成値) ----
A.metric=function(m,p,div){const h=p.led.h,S=k=>h.reduce((a,x)=>a+x[k],0);
 if(div==='agri')return S('a');if(div==='asset')return A.net(m,p);
 if(div==='profit'){const o=p.annual;return p.led.closed+(o>0?o*(1-T.TAX):o)}
 return S('a')+S('b')+S('g')};
A.stratLabel=function(m,p){const ha=Math.max(1,p.fields.length),hs=p.fields.filter(f=>f.house).length/ha,net=Math.max(1,A.net(m,p));
 const ctrl=m.stocks.filter(f=>f.owner===p.id&&(p.stocks[f.id]||0)>50000).length,sv=A.stockValue(m,p)/net,rs=p.rc&&p.rc.n?p.rc.r/p.rc.n:0,nb=Object.keys(p.biz).length;
 if(ctrl>=2)return'企業買収';if(sv>.22)return'投資家型';if(hs>.3)return'施設園芸';if(rs>.45)return'大規模稲作';if(nb>=4)return'事業多角化';return'露地野菜中心'};
A.TITLES=[[0,'見習い農家'],[5000,'独立農家'],[20000,'地域の担い手'],[50000,'農業法人代表'],[1e5,'十億農業王'],[3e5,'農業グループ総帥'],[1e6,'百億農業王'],[3e6,'農業財閥の長'],[1e7,'千億農業皇帝']];
A.titleOf=function(m,p){const v=Math.max(A.net(m,p),p.led?A.metric(m,p,'group'):0);let t=A.TITLES[0][1];for(const [x,n] of A.TITLES)if(v>=x)t=n;return t};
// ---- 毎季末の記帳・達成判定(resolveの最後、手番を進める直前) ----
A.longEnd=function(m){
 let tot=0;for(const p of m.players)tot+=p.fields.length;
 const fkOf=p=>Math.max(1,Math.ceil(p.fields.length/30));
 for(const p of m.players){
  let ext=0;for(const f of m.stocks)if(f.owner===p.id&&(p.stocks[f.id]||0)>50000){const r=(f.fin||[]).slice(-1)[0];if(r&&r.turn===m.turn)ext+=Math.max(0,r.rev-(p.sp[f.sector]||0))}
  p.led.h.push({a:p.tl.agri,b:p.tl.biz,g:ext});if(p.led.h.length>4)p.led.h.shift();
  p.tl={agri:0,biz:0};p.sp={};
  for(const h of p.rep.harv){p.rc.n++;if(h.c==='C012')p.rc.r++}
  if(p.rep.harv.length>40){const g={};for(const h of p.rep.harv){const e=g[h.c];if(!e)g[h.c]=Object.assign({},h,{n:1});else{const w=e.t+h.t||1;e.q=(e.q*e.t+h.q*h.t)/w;e.ym=(e.ym*e.t+h.ym*h.t)/w;e.t+=h.t;e.rev+=h.rev;e.n++}}p.rep.harv=Object.values(g)} // 報告表示用に作物ごとへ集約(保存サイズ対策。計算には使わない)
  const fk=fkOf(p);for(const x of p.machines)if(x.v0!==undefined){const over=Math.max(0,(m.turn-x.t0)/4-T.LIFE);x.value=x.v0*Math.min(1,x.fk/fk)*Math.max(.5,1-.08*over)}}
 // 市場全体の規模に応じた地価・労働市場(全員同じ)
 m.landMult=Math.min(8,1+tot/(m.params.landRef||150));m.lsc=Math.max(1,tot/40);
 // 達成判定: 部門×目標額。ターンは「経過した季の数」
 for(const p of m.players){if(p.bankrupt)continue;
  for(const div in A.DIVS){const v=A.metric(m,p,div);
   for(const g of A.GOALS){const k=div+'@'+g;if(p.ach[k]||v<g)continue;
    p.ach[k]={turn:m.turn+1,year:+((m.turn+1)/4).toFixed(2),val:Math.round(v),label:A.stratLabel(m,p),ha:p.fields.length,staff:p.staff.length,seasonal:p.seasonal.length,title:A.titleOf(m,p)}}}}
 let fin=false;
 if(m.mode==='challenge'){const k=m.div+'@'+A.GOALS[0];if(m.players.some(p=>p.ach[k])){fin=true;A.chResult(m)}}
 return fin};
A.chResult=function(m){const k=m.div+'@'+A.GOALS[0];
 const rows=m.players.map(p=>({id:p.id,name:p.name,turn:p.ach[k]?p.ach[k].turn:null,val:Math.round(A.metric(m,p,m.div)),bankrupt:!!p.bankrupt,info:p.ach[k]||null}));
 rows.sort((a,b)=>(a.turn==null)-(b.turn==null)||(a.turn||0)-(b.turn||0)||b.val-a.val);
 let rk=0,prev=null;rows.forEach((r,i)=>{if(r.turn!=null){if(r.turn!==prev){rk=i+1;prev=r.turn}r.rank=rk}else r.rank=rows.filter(x=>x.turn!=null).length+1+rows.filter((x,j)=>x.turn==null&&j<i).length});
 m.chRes=rows;return rows};
// ---- 自動作付け・一括管理(プレイヤーもBOTも同じ行動) ----
AC.bulkPlant=(m,p,a)=>{const n=Math.min(a.n||99999,99999);let done=0,fail='';
 for(let i=0;i<p.fields.length&&done<n;i++){const f=p.fields[i];if(f.crop||f.building)continue;if(a.landId&&f.landId!==a.landId)continue;if(a.house===true&&!f.house)continue;if(a.house===false&&f.house)continue;
  const r=AC.plant(m,p,{field:i,crop:a.crop,items:a.items,variety:a.variety});if(r.ok)done++;else{fail=r.msg;if(/資金/.test(r.msg))break}}
 return done?ok(done+'圃場に作付けしました'):ng(fail||'作付けできる圃場がありません')};
AC.bulkHire=(m,p,a)=>{const c=BY[a.card];if(!c||c.category!=='labor')return ng('不正です');let done=0,fail='';
 for(let i=0;i<(a.n||1);i++){const r=AC[c.contract==='permanent'?'hirePerm':'hire'](m,p,{card:c.id});if(r.ok)done++;else{fail=r.msg;break}}
 return done?ok(c.name+'を'+done+'人雇用しました'):ng(fail)};
AC.bulkHouse=(m,p,a)=>{let done=0,fail='';
 for(let i=0;i<p.fields.length&&done<(a.n||99999);i++){const f=p.fields[i];if(f.house||f.crop)continue;const r=AC.buildHouse(m,p,{field:i,card:a.card});if(r.ok)done++;else{fail=r.msg;if(/資金/.test(r.msg))break}}
 return done?ok(done+'圃場にハウスを建設しました'):ng(fail||'建設できる圃場がありません')};
AC.renewEquip=(m,p,a)=>{if(!m.mode)return ng('長期モード専用です');const i=p.machines.findIndex(x=>x.id===a.card);if(i<0)return ng('所有していません');const x=p.machines[i],c=BY[x.id];
 if(x.lessor!=null||c.auction)return ng('更新できません');const fk=A.fleet(m,p),cost=Math.round(c.cost*(m.env.cost[c.id]||1)*(1-A.synergy(m,p,0))*(1-m.env.mac.sub*.3)*fk*A.dm(m,'equip')),salv=Math.round(x.cost*Math.max(0,1-(m.turn-x.t0)/(4*T.LIFE))*.5),net=cost-salv;
 if(net>p.cash)return ng('資金が足りません');p.cash-=net;A.tally(m,0,cost,p);p.machines[i]={id:c.id,cost:c.cost*fk,t0:m.turn,upkeep:c.upkeep*fk,effect:c.effect,value:c.value,crop:c.crop,fk,v0:c.value};return ok(c.name+'を更新しました（'+net+'万円）')};
AC.renewHouse=(m,p,a)=>{if(!m.mode)return ng('長期モード専用です');const f=p.fields[a.field];if(!f||!f.house||f.crop)return ng('更新できません');const c=BY[f.house];
 const cost=Math.round(c.cost*.7*(1+(f.eff.facility_cost_pct||0)/100)*(m.env.cost[c.id]||1)*(1-A.synergy(m,p,0))*(1-m.env.mac.sub*.3)*A.dm(m,'equip'));if(cost>p.cash)return ng('資金が足りません');
 p.cash-=cost;f.hage=m.turn;A.tally(m,0,cost,p);return ok('ハウスを更新しました')};
// 自動運用: 季ごとの作付け優先順位・不足労力の補充・老朽設備の更新を、行動確定時に同じ行動APIで実行する
AC.autoSet=(m,p,a)=>{const pl={};for(let s=0;s<4;s++)pl[s]=((a.plant||{})[s]||[]).filter(id=>BY[id]&&BY[id].category==='crop').slice(0,6);
 p.auto={plant:pl,hire:!!a.hire,renew:!!a.renew,on:a.on!==false};return ok('自動運用を設定しました')};
A.autoRun=function(m,p){const au=p.auto;if(!au||!au.on)return;const s=m.turn%4,L=au.plant[s]||[];
 if(L.length)for(let i=0;i<p.fields.length;i++){const f=p.fields[i];if(f.crop||f.building)continue;
  for(const id of L){const r=AC.plant(m,p,{field:i,crop:id});if(r.ok)break}}
 if(au.renew){for(const x of p.machines.slice()){if(x.v0===undefined)continue;const age=(m.turn-x.t0)/4;if(age>=T.LIFE||x.fk<A.fleet(m,p))AC.renewEquip(m,p,{card:x.id})}
  p.fields.forEach((f,i)=>{if(f.house&&!f.crop&&(m.turn-f.hage)/4>=T.HLIFE)AC.renewHouse(m,p,{field:i})})}
 if(au.hire){let g=0;while(g++<60&&A.laborHave(m,p)<A.laborNeed(m,p)*1.02&&p.staff.length<A.cap(m,p,'staff')){if(!AC.hirePerm(m,p,{card:'L005'}).ok)break}}};

// ================================================================
// 長期用BOT: 同じ行動API(A.act)・公開情報と自分の状態だけで判断。志向(ST)はBOTの選択だけを変える。
// ================================================================
A.LSTYLES=['堅実農家','若手起業家','投資家','地域協調','施設園芸','大規模稲作','企業買収'];
const ST=[
 {lev:.5,inv:0,house:0,rice:.1,ma:0,biz:.3,exp:.85},
 {lev:1,inv:0,house:.2,rice:0,ma:0,biz:.6,exp:.95},
 {lev:.6,inv:.3,house:.1,rice:0,ma:0,biz:.2,exp:.7},
 {lev:.4,inv:.05,house:.1,rice:.2,ma:0,biz:.4,exp:.8},
 {lev:.8,inv:0,house:1,rice:0,ma:0,biz:.3,exp:.85},
 {lev:.8,inv:0,house:0,rice:.7,ma:0,biz:.2,exp:.9},
 {lev:.8,inv:.1,house:.1,rice:0,ma:1,biz:.3,exp:.65}];
const CROPS=A.CROPS,LAB=['L005','L003'];
const MACH=[['M004',1],['M005',1],['M006',1],['M007',1],['M008',1],['M009',1],['M019',1],['M015',0],['M016',0],['M021',2],['M022',2],['M023',2],['M025',2],['M024',2]];
const BIZ=['BUS005','BUS006','BUS007','BUS004','BUS001','BUS002','BUS008'];
A.longBot=function(m,pid){const p=m.players[pid];if(!p||p.bankrupt||p.ready||m.done)return;
 const S=ST[p.style%ST.length],act=a=>A.act(m,pid,a),s=m.turn%4,E=m.env;
 const wageT=()=>p.staff.reduce((a,x)=>a+BY[x.id].cost/4,0)*(p.staffRaise||1)*E.mac.wage;
 const reserve=()=>{const itr=p.loans.reduce((x,l)=>x+l.bal*(l.rate+.01)/4,0),upk=p.machines.reduce((x,y)=>x+y.upkeep,0)+p.fields.reduce((x,f)=>x+(f.house?BY[f.house].upkeep:0),0);
  let r=T.BUFFER+2.2*wageT()+2*itr+upk/4;if(s===3)r+=upk+Math.max(0,p.annual)*T.TAX*1.15+p.loans.filter(l=>l.due<=m.turn+1).reduce((x,l)=>x+l.bal,0);return r};
 // 地域との関係(農地取得には平均信頼45以上が必要)
 if(A.trust(p)<62)for(let i=0;i<3&&p.ap>=1;i++)act({type:'community',nb:i,action:'visit'});
 // 販路: 開拓済みの相場販路を単価順(固定契約は使わない)
 {const l=p.unlocked.filter(id=>BY[id]&&BY[id].pricing==='market').sort((a,b)=>BY[b].price_multiplier-BY[a].price_multiplier).slice(0,4);if(l.length)act({type:'sellPlan',order:l});
  if(p.ap>=2&&p.cash>1500+reserve()&&p.unlocked.length<A.BASE_CH.length+4&&p.used.length<2&&A.LADDER.some(x=>!p.unlocked.includes(x)))act({type:'strategy',card:'STR008'})}
 // 資金調達: 規模拡大資金(上限は与信と種類別枠。自動返済は決算で行われる)
 const net=A.net(m,p),debt=A.debt(p),lm=Math.max(1,net/6000),freeN=p.fields.filter(f=>!f.crop&&!f.building).length,plantNeed=freeN*170;
 if(S.lev>0&&m.turn>=1){const t=A.LOANS[2],have=p.loans.filter(l=>l.id==='expansion').reduce((a,l)=>a+l.bal,0),lim=Math.min(t[2]*lm-have,Math.max(500,net*1.5)-debt,net*S.lev*.5-debt),want=plantNeed+reserve()+net*.12*S.exp-p.cash;
  if(lim>=200&&want>100)act({type:'borrow',loan:'expansion',amount:Math.floor(Math.min(lim*.8,want))})}
 // 作付け: 空き圃場ごとに、価格の飽和・労力・ハウスを織り込んだ1季当たり期待利益が最大の作物
 const planned={},fx=(()=>{const g=p.machines;const gen=Math.min(0,...g.filter(x=>x.effect==='labor'&&!x.crop).map(x=>x.value));return 1+gen})();
 const cands=CROPS.filter(c=>c.seasons.includes(s)&&c.id!=='C020');const riceN=p.fields.filter(f=>f.crop&&f.crop.id==='C012').length;
 let nPlant=0;const free=[];p.fields.forEach((f,i)=>{if(!f.crop&&!f.building)free.push(i)});
 for(const i of free){const f=p.fields[i];let best=null;
  for(const c of cands){if(T.FAC_CROPS.has(c.id)&&!f.house)continue;if(m.turn+c.turns>m.years*4)continue;const j=cidx(c.id),hy=f.house?T.HOUSE[f.house].y*(1+(f.eff.greenhouse_yield_pct||0)/100):1;
   const ef=clamp(E.dm[j]-T.SAT*(m.supPrev[j]+(planned[j]||0))/T.MKT(j),.45,1.5),ja=1+.3*(ef-1);
   let rev=c.revenue*hy*.9*ja*(1+(c.id==='C012'?(f.eff.rice_yield_pct||0)/100:0)+(f.eff.yield_pct||0)/100);
   if(c.id==='C012')rev+=A.riceSub(m,p,1)-(p.machines.some(x=>x.id==='M023')?0:rev*.035);
   const lab=c.labor*Math.max(.2,fx)*1.8*c.turns,heat=f.house?(s===3?8:0)*c.turns/4:0;
   let sc=(rev-c.cost*.95-lab-heat)/c.turns;if(c.id==='C012'&&S.rice>0)sc*=1+S.rice*.35;
   if(!best||sc>best.sc)best={c,sc,rev:c.revenue*hy}}
  if(best&&best.sc>0&&p.cash-best.c.cost>wageT()*1.3+120&&act({type:'plant',field:i,crop:best.c.id}).ok){planned[cidx(best.c.id)]=(planned[cidx(best.c.id)]||0)+best.rev;nPlant++}}
 // 労力: 必要量に足りなければ常勤を採用(管理者・家族・ベテランの順)。賃金の支払い余力を超えない
 {let g=0;while(g++<80&&A.laborHave(m,p)<A.laborNeed(m,p)*1.04&&p.staff.length<A.cap(m,p,'staff')&&p.cash>wageT()*1.3+60){
   const cnt=id=>p.staff.filter(x=>x.id===id).length;let id='L005';
   if(cnt('L002')<A.limOf(m,p,'L002'))id='L002';else if(cnt('L006')<A.limOf(m,p,'L006')&&p.fields.length>=8)id='L006';else if(S.house>=.5&&cnt('L008')<A.limOf(m,p,'L008'))id='L008';else if(S.rice>=.5&&cnt('L007')<A.limOf(m,p,'L007'))id='L007';
   if(!act({type:'hirePerm',card:id}).ok){if(id!=='L005'&&act({type:'hirePerm',card:'L005'}).ok)continue;break}}
  // それでも足りない分は季節雇用(今季だけ)
  g=0;while(g++<40&&A.laborHave(m,p)<A.laborNeed(m,p)*.98&&p.cash>wageT()*1.3+60&&p.seasonal.length<A.cap(m,p,'seasonal')){if(!act({type:'hire',card:'L011'}).ok)break}}
 // 設備: 省力効果が年間の償却+維持費を明らかに上回るもの
 {const N=A.laborNeed(m,p),fk=A.fleet(m,p);
  for(const [id,k] of MACH){if(p.machines.some(x=>x.id===id))continue;const c=BY[id];if(k===2&&S.rice<=0)continue;if(k===0&&p.cash<4000)continue;
   const share={planting_labor:.25,harvest_labor:.35,spray_labor:.15,shipping_labor:.15}[c.effect]||1,red=k===1?Math.abs(c.value)*share:0.1,cost=c.cost*fk;
   if(k===1&&N*red*7<1.3*(cost/T.LIFE+c.upkeep*fk))continue;if(p.cash<cost*1.1+reserve())continue;act({type:'buyEquip',card:id})}
  for(const x of p.machines.slice()){if(x.v0===undefined)continue;if((m.turn-x.t0)/4>=T.LIFE-.5||x.fk<fk&&p.cash>BY[x.id].cost*fk+reserve()*2)act({type:'renewEquip',card:x.id})}}
 // 施設(施設園芸志向): 空き圃場に簡易ハウス
 if(S.house>0&&p.cash>reserve()+600)for(let i=0;i<p.fields.length;i++){const f=p.fields[i];if(f.house||f.crop||p.cash<reserve()+400)continue;
  if(i>=Math.ceil(p.fields.length*(.3+.5*S.house)))break;act({type:'buildHouse',field:i,card:'M011'})}
 for(let i=0;i<p.fields.length;i++){const f=p.fields[i];if(f.house&&!f.crop&&(m.turn-f.hage)/4>=T.HLIFE-.5&&p.cash>reserve()+600)act({type:'renewHouse',field:i})}
 // 農地: 余剰資金のうち拡大に回す割合で、大きい区画から。申込みの合計が手持ち資金を超えない
 {let budget=(p.cash-reserve()-p.fields.length*20)*S.exp;const tr=A.trust(p);
  if(tr>=45&&budget>0){const lots=m.market.landAvail.map(id=>BY[id]).filter(c=>c&&c.tmpl).sort((a,b)=>b.area_ha-a.area_ha);let n=0;
   outer:while(n++<12){let bought=false;for(const c of lots){const pr=Math.round(c.price*(m.landMult||1));if(pr<=budget&&p.fields.length+c.area_ha<=A.cap(m,p,'ha')){if(act({type:'buyLand',card:c.id}).ok){budget-=pr;bought=true;continue outer}}}if(!bought)break}}}
 // 事業(多角化)・株式・企業買収
 {const free=p.cash-reserve()-p.fields.length*40;
  if(S.biz>0&&free>1500&&p.fields.length>=6&&m.turn>=4){for(const k of BIZ){if(p.biz[k])continue;const c=BY[k];if(c.cost<=free*S.biz){act({type:'business',card:k});break}}}
  if(S.inv>0&&m.turn>=4){const target=net*S.inv,have=A.stockValue(m,p);if(have<target&&free>800){const f=m.stocks.slice().sort((a,b)=>(b.earn||1)-(a.earn||1))[m.turn%8%4];const q=Math.floor(Math.min(target-have,free*.5)/f.price*10000/100)*100;if(q>=100)act({type:'trade',firm:f.id,q:Math.min(q,20000)})}}
  if(S.ma>0&&m.turn>=8&&free>4000){let best=null;for(const f of m.stocks){if(f.owner!=null)continue;const pv=A.mnaPreview(m,p,f.id);if(!pv||!pv.afford||pv.cash>free*.9)continue;const sc=pv.pols.normal.net/pv.cash;if(!best||sc>best.sc)best={f,sc,pv}}
   if(best&&best.sc>.04&&!m.orders.some(o=>o.pid===pid))act({type:'trade',firm:best.f.id,q:Math.ceil(best.pv.need/100)*100})}}
 act({type:'end'})};
// セーブ読み込み後: 区画の個別IDをカード表に再登録
A.relink=function(m){for(const p of m.players)for(const f of p.fields){const id=f.landId;if(id&&id.includes('#')&&!BY[id]){const t=BY[id.split('#')[0]];if(t)A.regInst(id,t)}}};
// ---- 一括操作(UIから。BOTと同じ行動APIの組み合わせ) ----
// 季ごとの「期待利益が高い作物」: 価格の飽和・労力を除いた単純な目安(自動運用の初期設定に使う)
A.autoRecipe=function(m,p){const g=p.machines,gen=Math.min(0,...g.filter(x=>x.effect==='labor'&&!x.crop).map(x=>x.value)),pl={};
 for(let s=0;s<4;s++)pl[s]=A.CROPS.filter(c=>c.seasons.includes(s)&&c.id!=='C020'&&!T.FAC_CROPS.has(c.id)).map(c=>({id:c.id,sc:(c.revenue*.9-c.cost-c.labor*Math.max(.2,1+gen)*1.8*c.turns)/c.turns})).sort((a,b)=>b.sc-a.sc).slice(0,4).map(x=>x.id);
 return pl};
AC.autoHire=(m,p)=>{if(!m.mode)return ng('長期モード専用です');let g=0;while(g++<80&&A.laborHave(m,p)<A.laborNeed(m,p)*1.04&&p.staff.length<A.cap(m,p,'staff')){if(!AC.hirePerm(m,p,{card:'L005'}).ok)break}
 return ok('常勤を'+(g-1)+'人採用しました（必要 '+A.laborNeed(m,p).toFixed(0)+' / 確保 '+A.laborHave(m,p).toFixed(0)+'）')};
AC.renewAll=(m,p)=>{if(!m.mode)return ng('長期モード専用です');let n=0;const fk=A.fleet(m,p);
 for(const x of p.machines.slice()){if(x.v0===undefined)continue;if((m.turn-x.t0)/4>=T.LIFE-1||x.fk<fk){if(AC.renewEquip(m,p,{card:x.id}).ok)n++}}
 p.fields.forEach((f,i)=>{if(f.house&&!f.crop&&(m.turn-f.hage)/4>=T.HLIFE-1&&AC.renewHouse(m,p,{field:i}).ok)n++});return n?ok(n+'件を更新しました'):ng('更新が必要な設備はありません')};
// 自由経営の終了(自分たちで区切りをつける)。順位は純資産
A.freeEnd=function(m){if(m.mode!=='free'||m.done)return false;m.done=true;m.phase='done';m.result=A.ranking(m);return true};
AC.freeEnd=(m,p)=>m.mode==='free'?(A.freeEnd(m),ok('自由経営を終了しました')):ng('自由経営のみです');

})();
