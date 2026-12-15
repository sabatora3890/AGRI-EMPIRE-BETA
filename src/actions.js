(function(){const A=globalThis.AGRI,BY=A.BY,T=A.T,ok=A.ok,ng=A.ng,clamp=A.clamp,cidx=A.cidx;
const EVC=A.CARDS.filter(c=>c.category==='event');
const GROUP={};EVC.forEach(c=>(GROUP[c.event_group]=GROUP[c.event_group]||[]).push(+c.id.slice(2)));
const SEASON=['spring','summer','autumn','winter'];
const NAME=id=>BY['EV'+String(id).padStart(3,'0')].name;A.evName=NAME;
const MACN=['fuel','fert','wage','rate','fx','log','sub'];
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
// ===== 季節の環境（全員共通・公開情報） =====
A.drawEnv=function(m){
 const s=m.turn%4,E=m.env={w:0,pest:false,disease:false,dm:Array(20).fill(1),mac:{fuel:1,fert:1,wage:1,rate:0,fx:1,log:1,sub:.10},
  ev:[],cap:{},ch:{},pm:1,pmCrop:{},cost:{},labNeed:1,labHave:1,labCrop:null,waste:1,hireMult:1,qa:0,snow:0,opp:null,landDisc:0,cprem:0,absentTr:0,riceStd:false,subRice:0,news:[]};
 if(s===0){m.annual={id:A.pick(m,GROUP.annual),until:m.turn+4}}
 if(!m.annual)m.annual={id:A.pick(m,GROUP.annual),until:m.turn+4};
 let sid=A.pick(m,GROUP[SEASON[s]].concat(GROUP.all_season));if(m.force&&m.force[m.turn])sid=m.force[m.turn];
 const ids=[m.annual.id,sid];E.ev=ids;
 E.w=A.norm(m,0,T.WSD);const dsd=T.DSD;E.dm=E.dm.map(()=>Math.exp(A.norm(m,T.DMU,dsd)));
 E.pest=A.rnd(m)<T.PPEST[s];E.disease=A.rnd(m)<T.PDIS[s];
 if(m.costNext){Object.assign(E.cost,m.costNext);m.costNext=null}
 for(const id of ids){const e=A.EV[id];if(!e)continue;
  if(e.w)E.w+=e.w;for(const [sel,mu] of e.dm||[])for(const j of sel)E.dm[j]*=mu;
  if(e.pest)E.pest=true;if(e.disease)E.disease=true;if(e.mac)for(const k in e.mac){if(k==='rate')E.mac.rate+=e.mac[k];else E.mac[k]=e.mac[k]}
  for(const [sec,mu] of e.st||[]){m.stocks[sec].mult*=mu;m.stocks[sec].price=Math.max(1,Math.round(m.stocks[sec].price*Math.sqrt(mu)))}
  if(e.stAll)m.stocks.forEach(f=>{f.mult*=e.stAll;f.price=Math.max(1,Math.round(f.price*Math.sqrt(e.stAll)))});
  if(e.cap)for(const k in e.cap)E.cap[k]=(E.cap[k]||1)*e.cap[k];
  if(e.ch)for(const k in e.ch)E.ch[k]=(E.ch[k]||1)*e.ch[k];
  if(e.pm)E.pm*=e.pm;if(e.pmCrop)for(const k in e.pmCrop)E.pmCrop[k]=e.pmCrop[k];
  if(e.cost)Object.assign(E.cost,e.cost);if(e.costNext)m.costNext=e.costNext;
  if(e.labNeed)E.labNeed*=e.labNeed;if(e.labHave)E.labHave*=e.labHave;if(e.labCrop)E.labCrop=e.labCrop;
  if(e.waste)E.waste*=e.waste;if(e.hireMult)E.hireMult*=e.hireMult;if(e.qaBonus)E.qa=e.qaBonus;
  if(e.snowCost)E.snow=e.snowCost;if(e.opp)E.opp=e.opp;if(e.absentTr)E.absentTr=e.absentTr;
  if(e.cprem)E.cprem=e.cprem;if(e.riceStd)E.riceStd=true;if(e.subRice)E.subRice=e.subRice;
  if(e.offer==='land')E.landDisc=e.disc;
  if(e.tr)for(const p of m.players)p.nb.forEach(n=>n.trust=clamp(n.trust+e.tr,0,100));
  if(e.scandal){const f=A.pick(m,m.stocks);f.mult*=.75;f.divm=.5;E.news.push(f.name+'に不祥事の報道')}
  if(e.divShock){const f=A.pick(m,m.stocks);f.divm=e.divShock;f.mult*=e.divShock>1?1.06:.94;E.news.push(f.name+(e.divShock>1?'が増配を発表':'が減配を発表'))}
  if(e.fxShock){const v=A.rnd(m)<.5?.9:1.1;E.mac.fx=v;E.news.push('為替が急変（'+(v>1?'円安':'円高')+'）');m.stocks[4].mult*=v>1?1.04:.96}
  if(e.award)E.award=true;
  const stn=(e.st||[]).concat(e.stAll?[]:[]);for(const [sec,mu] of stn)E.news.push(m.stocks[sec].name+(mu>1?'に好材料：':'に悪材料：')+NAME(id));
 }
 // 見出しニュース
 E.headline=ids.map(NAME);
 m.news.unshift(...E.news.map(t=>({turn:m.turn,text:t})),{turn:m.turn,text:'今季: '+E.headline.join('／')});m.news=m.news.slice(0,40);
 // 個人イベント(各プレイヤー25%)
 for(const p of m.players){p.offer=null;if(p.bankrupt)continue;
  if(A.rnd(m)<.25){const pool=GROUP.personal.filter(i=>personalOk(p,i));if(pool.length)p.offer={id:A.pick(m,pool),turn:m.turn}}}
 return E};
function personalOk(p,i){const e=A.PERSONAL[i].elig;if(!e)return true;
 if(e==='machine')return p.machines.length>0;if(e==='irrig')return p.machines.some(x=>x.id==='M015'||x.id==='M024');
 if(e==='store')return p.machines.some(x=>x.id==='M017'||x.id==='M018');if(e==='house')return p.fields.some(f=>f.house);
 if(e==='lease')return p.fields.some(f=>f.lease);if(e==='staff')return p.staff.length>0;if(e==='loan')return p.loans.length>0;
 if(e==='stock')return Object.values(p.stocks).some(v=>v>0);if(e==='biz')return Object.keys(p.biz).length>0;return true}
// ===== 戦略カード効果の合計 =====
A.eff=function(m,p,key,tgt){let v=0;for(const a of p.actives)if(a.until>m.turn&&!a.spent){const e=BY[a.id].effects;if(e[key]!=null&&(tgt==null||a.target==null||a.target===tgt))v+=e[key]}return v};
T.FIT=[.6,.6,.8,.8,1,.9,.5,.4]; // 重工/人材/種苗/化学/食品/物流/エネルギー/銀行 の売上相乗効果の適合度

// 企業買収の事前確認: 必要資金・期待収益・維持費・経営リスク(公開情報と自社の数字だけで計算。全員同じ式)
A.mnaPreview=function(m,p,firmId){const f=m.stocks.find(x=>x.id===firmId);if(!f)return null;
 const held=p.stocks[f.id]||0,need=Math.max(0,50100-held),stake=need*f.price/10000,prem=stake*(.5*Math.min(.3,need/100000*m.params.impact)+.01)/*買い注文の価格への影響と手数料*/,integ=(50100*f.price/10000)*T.INTEG,cash=stake+prem+integ;
 const yrsLeft=Math.max(.25,(m.years*4-m.turn-1)/4),yearRev=Math.max(2200,p.stats.rev/Math.max(1,m.turn/4)),avg=f.earnAvg||1;
 const pols={};for(const [k,pm,syn,risk,loss] of [['normal',1,1,.04,.12],['research',.6,1.15,.05,.07],['margin',1.4,.85,.12,.12]]){
  const dv=A.divPerYear(m,f,50100,k),sy=yearRev*T.GSYN*T.FIT[f.sector]*syn,up=A.upkeepBase(f)*(k==='research'?.65:k==='margin'?1.35:1);
  pols[k]={div:Math.round(dv),syn:Math.round(sy),upkeep:Math.round(up),risk,expLoss:Math.round(risk*(loss*50100*f.price/10000+dv*.5)),net:Math.round(dv+sy-up-risk*(loss*50100*f.price/10000+dv*.5)),growth:k==='research'?.045:k==='margin'?.01:.015}}
 const interest=Math.max(0,cash-Math.max(0,p.cash-900))*.04;
 return {firm:f.id,name:f.name,need,stake:Math.round(stake),prem:Math.round(prem),integ:Math.round(integ),cash:Math.round(cash),afford:p.cash>=cash,shortfall:Math.max(0,Math.round(cash-p.cash)),interest:Math.round(interest),yrsLeft,pols,
  payback:k=>{const x=pols[k];const n=x.net-interest;return n>0?cash/n:Infinity},taken:f.owner!=null,owner:f.owner}};
// 年間配当(万円): 決算の純利益 × 持株比率 × 配当性向。支配株主が決めた経営方針で配当性向が変わる(研究開発は内部留保、利益重視は高配当)
A.divPerYear=function(m,f,h,pol){const r=(f.res||[]).slice(-1)[0],net=r?r.net:f.base*10*.0648,pay=Math.min(.85,Math.max(.15,Math.min(.6,f.div/.065))*(pol==='research'?.5:pol==='margin'?2:1)*(f.divm||1));return net*h/100000*pay};
A.upkeepBase=f=>Math.round(180*Math.max(.5,Math.min(1.4,f.base/900))); // 経営権を持つ企業の年間維持費(会社の規模に比例)
A.groupSyn=function(m,p){let v=0;for(const f of m.stocks){if((p.stocks[f.id]||0)<=50000)continue;const pol=f.pol[p.id];v+=T.GSYN*T.FIT[f.sector]*(pol==='research'?1.15:pol==='margin'?.85:1)}return Math.min(.3,v)};
A.synergy=function(m,p,sector){const f=m.stocks[sector];if((p.stocks[f.id]||0)<=50000)return 0;const pol=f.pol[p.id];return T.SYN[sector]+(pol==='research'?.03:pol==='margin'?-.03:0)};
const tally=(m,sec,v,p)=>{m.tal[sec]=(m.tal[sec]||0)+v;if(p&&p.sp)p.sp[sec]=(p.sp[sec]||0)+v};
A.tally=tally;
const live=(m,p)=>!m.done&&!p.bankrupt&&m.phase==='plan';
const own=(m,p)=>p.id;
// ===== 公開行動API: プレイヤーもBOTも必ずここだけを通る =====
A.act=function(m,pid,a){
 const p=m.players[pid];if(!p)return ng('プレイヤーが存在しません');
 if(!live(m,p))return ng('今は操作できません');
 if(p.ready&&a.type!=='unready')return ng('行動確定済みです');
 const f=A.ACT[a.type];if(!f)return ng('不明な操作です');
 try{return f(m,p,a)}catch(e){return ng('エラー: '+e.message)}};
const AC=A.ACT={};
AC.end=(m,p)=>{if(m.mode&&p.auto)A.autoRun(m,p);p.ready=true;return ok('行動を確定')};
AC.stockInput=(m,p,a)=>{const it=BY[a.card],n=a.n;if(!it||it.category!=='input')return ng('資材が不正です');if(!Number.isInteger(n)||n<1||n>20)return ng('1〜20個で指定します');
 const have=(p.mat&&p.mat[it.id])||0;if(have+n>40)return ng('買い置きは1種類40個までです');const cost=inputCost(m,p,it.cost)*n;if(cost>p.cash)return ng('資金が足りません');
 p.cash-=cost;p.annual-=cost;p.stats.cost+=cost;p.mat=p.mat||{};p.mat[it.id]=have+n;tally(m,3,cost*.7,p);return ok(it.name+'を'+n+'個買い置きしました（'+cost+'万円）')};
AC.unready=(m,p)=>{p.ready=false;return ok()};
const inputCost=(m,p,c)=>{let d=A.eff(m,p,'input_discount')+A.eff(m,p,'product_discount')+A.synergy(m,p,3);return Math.round(c*(1-Math.min(.5,d))*A.dm(m,'input'))};
AC.plant=(m,p,a)=>{
 const f=p.fields[a.field],c=BY[a.crop];if(!f||!c||c.category!=='crop')return ng('圃場または作物が不正です');
 if(f.crop)return ng('この圃場は使用中です');if(T.FAC_CROPS.has(c.id)&&!f.house)return ng('この作物は施設（ハウス）が必要です');if(f.building)return ng('建設中です');
 if(!c.seasons.includes(m.turn%4))return ng('この季節には植えられません');
 if(m.turn+c.turns>m.years*4)return ng('試合終了までに収穫できません');
 if(f.lease&&m.turn+c.turns>f.lease)return ng('賃借期間内に収穫できません');
 const items=[],slots=new Set();let cost=Math.round(c.cost*(1-.25*(1-(m.env.cost.seed||1)))*(c.id==='C012'?1-A.riceScale(p,1):1)*A.dm(m,'input')); 
 let spend=0;const useMat=[];
 for(const id of a.items||[]){const it=BY[id];if(!it||it.category!=='input')return ng('資材が不正です');if(slots.has(it.slot))return ng('同じ区分の資材は1つまでです');slots.add(it.slot);items.push(id);const own=p.mat&&p.mat[id]>0;if(own)useMat.push(id);const ic=own?0:inputCost(m,p,it.cost);cost+=ic;spend+=ic;tally(m,3,(own?inputCost(m,p,it.cost):ic)*.7)}
 let variety=null,vreq=null;
 if(a.variety){const v=BY[a.variety];if(!v||v.category!=='variety'||v.crop!==c.id)return ng('品種が不正です');
  const vc=Math.round(v.cost*(m.env.cost.seed||1)*(1-A.synergy(m,p,2))*A.dm(m,'input'));cost+=vc;tally(m,2,vc,p);
  if(v.rarity==='N')variety=v.id;else vreq=v.id}
 tally(m,2,c.cost*.25,p);
 const yb=p.actives.find(x=>BY[x.id].effects.yield_bonus&&x.until>m.turn&&!x.spent);
 cost=Math.round(cost*(1-A.bulk(m,p)));
 if(cost>p.cash)return ng('資金が足りません');p.plantSpend=(p.plantTurn===m.turn?p.plantSpend:0)+cost;p.plantTurn=m.turn;
 p.cash-=cost;p.stats.cost+=cost;p.annual-=cost;useMat.forEach(id=>{p.mat[id]--});
 const rp=A.rotPen(f,c.id),fam=T.FAM[c.id];f.rot={fam,n:(f.rot&&f.rot.fam===fam)?f.rot.n+1:0,heal:fam==='稲'?2:(fam==='牧草'||fam==='豆')?1:0};
 f.crop={id:c.id,rot:rp,left:c.turns,total:c.turns,q:1,items,variety,vreq,vcost:vreq?Math.round(BY[vreq].cost*(m.env.cost.seed||1)):0,yb:0,t0:m.turn};
 if(yb){f.crop.yb=BY[yb.id].effects.yield_bonus;yb.spent=true}
 A.logp(p,m.turn,c.name+'を第'+(a.field+1)+'圃場に作付(−'+cost+'万円)');
 return ok(c.name+'を作付けしました')};
AC.clear=(m,p,a)=>{const f=p.fields[a.field];if(!f||!f.crop||f.crop.left!==f.crop.total||f.crop.t0!==m.turn)return ng('取り消せません');f.crop=null;return ok()};
AC.hire=(m,p,a)=>{const c=BY[a.card];if(!c||c.category!=='labor'||c.contract!=='seasonal')return ng('不正な雇用です');
 if(p.seasonal.length>=A.cap(m,p,'seasonal'))return ng('季節雇用は14人までです');if(A.hireStock(m,p,c.id)<=0)return ng('この区分の人材は今季は確保できません');
 const cost=A.hireCost(m,p,c.id);if(cost>p.cash)return ng('資金が足りません');
 p.cash-=cost;p.annual-=cost;p.stats.cost+=cost;p.seasonal.push(c.id);m.lab.hired++;m.lab.used[c.id]=(m.lab.used[c.id]||0)+1;tally(m,1,cost,p);return ok(c.name+'を雇用（'+cost+'万円）')};
AC.hirePerm=(m,p,a)=>{const c=BY[a.card];if(!c||c.category!=='labor'||c.contract!=='permanent')return ng('不正な雇用です');
 if(p.staff.length>=A.cap(m,p,'staff'))return ng('常勤は'+A.cap(m,p,'staff')+'人までです');const LIM=A.limOf(m,p,c.id);if(LIM&&p.staff.filter(x=>x.id===c.id).length>=LIM)return ng(c.name+'はこれ以上採用できません');if(p.cash<c.cost/4)return ng('資金が足りません');
 p.staff.push({id:c.id,t0:m.turn});return ok(c.name+'を採用（年俸'+c.cost+'万円）')};
AC.fire=(m,p,a)=>{if(!p.staff[a.idx])return ng('対象がいません');p.staff.splice(a.idx,1);return ok('退職')};
const marketCost=(m,p,c)=>{const sub=m.env.mac.sub*.3;return Math.round(c.cost*(m.env.cost[c.id]||1)*(1-A.synergy(m,p,0))*(1-sub)*A.dm(m,'equip'))};
AC.buyEquip=(m,p,a)=>{const c=BY[a.card];if(!c||c.category!=='equipment'||/^M01[1-4]$/.test(c.id))return ng('不正な設備です');
 if(p.machines.some(x=>x.id===c.id))return ng('すでに所有しています');
 if(c.crop&&!p.fields.some(f=>f.crop&&f.crop.id===c.crop||!f.crop))return ng('対象作物がありません');
 const fk=A.fleet(m,p),cost=Math.round(marketCost(m,p,c)*fk);
 if(c.auction){const bid=Math.round(a.bid||0);if(bid<cost||bid>p.cash)return ng('入札額は'+cost+'万円以上、手持ち資金以内で指定します');m.reqs.push({k:'equip',pid:p.id,card:c.id,bid});p.pend.push({k:'equip',card:c.id,bid});return ok('入札しました（結果は季節の終わりに確定）')}
 if(cost>p.cash)return ng('資金が足りません');p.cash-=cost;p.machines.push({id:c.id,cost:c.cost*fk,t0:m.turn,upkeep:c.upkeep*fk,effect:c.effect,value:c.value,crop:c.crop,...(m.mode?{fk,v0:c.value}:{})});tally(m,0,cost,p);return ok(c.name+'を購入')};
AC.resched=(m,p)=>{if(!p.loans.length)return ng('借入がありません');if(p.ap<2)return ng('行動力が足りません');if(p.reschT!=null&&m.turn-p.reschT<4)return ng('条件変更は年1回までです');
 const fee=Math.round(A.debt(p)*.01);if(fee>p.cash)return ng('手数料が足りません');p.ap-=2;p.cash-=fee;p.reschT=m.turn;p.loans.forEach(l=>{l.due+=4;l.rate+=.005});A.logp(p,m.turn,'銀行と返済条件を変更（期限延長・金利+0.5%）');return ok('返済条件を変更しました')};
AC.leaseback=(m,p,a)=>{if(p.fields.some(f=>f.landId===a.landId&&f.lessor!=null))return ng('借りている農地です');const idx=p.fields.map((f,i)=>f.landId===a.landId&&f.owned?i:-1).filter(i=>i>=0);if(!idx.length)return ng('売却できる自己所有地がありません');if(idx.some(i=>p.fields[i].crop))return ng('作付け中は売却できません');
 const fs=idx.map(i=>p.fields[i]),price=fs.reduce((x,f)=>x+f.price,0);p.cash+=Math.round(price*.9);fs.forEach(f=>{f.owned=false;f.lease=m.turn+4;f.rent=Math.round(price*.06/fs.length*fs.length/fs.length)});return ok('売却して賃借に切り替えました（'+Math.round(price*.9)+'万円）')};
AC.sellEquip=(m,p,a)=>{const i=p.machines.findIndex(x=>x.id===a.card);if(i<0)return ng('所有していません');if(p.machines[i].lessor!=null)return ng('借りている設備は売却できません');if(m.deals&&m.deals.some(d=>d.state==='active'&&d.kind==='machine'&&d.card===a.card&&d.lender===p.id))return ng('貸し出し中です');const x=p.machines[i];
 p.cash+=Math.round(x.cost*Math.max(0,1-(m.turn-x.t0)/(4*T.LIFE))*.5);p.machines.splice(i,1);return ok('売却しました')};
AC.buildHouse=(m,p,a)=>{const f=p.fields[a.field],c=BY[a.card];if(!f||!c||!/^M01[1-4]$/.test(c.id))return ng('不正です');if(f.crop||f.house)return ng('空き圃場にのみ建設できます');
 const cost=Math.round(c.cost*(1+(f.eff.facility_cost_pct||0)/100)*(m.env.cost[c.id]||1)*(1-A.synergy(m,p,0))*(1-m.env.mac.sub*.3)*A.dm(m,'equip'));if(cost>p.cash)return ng('資金が足りません');
 p.cash-=cost;f.house=c.id;f.hage=m.turn;tally(m,0,cost,p);return ok(c.name+'を建設')};
AC.buyLand=(m,p,a)=>{const c=BY[a.card];if(!c||c.category!=='land'||c.acquisition==='initial')return ng('不正な農地です');
 if(!m.market.landAvail.includes(c.id))return ng('すでに取得済みです');const pendHa=m.mode?p.pend.filter(x=>x.k==='land'&&!x.lease).reduce((a,x)=>a+BY[x.card].area_ha,0):0;if(p.fields.length+pendHa+c.area_ha>A.cap(m,p,'ha'))return ng('農地は'+A.cap(m,p,'ha')+'haまでです');
 const tr=A.trust(p);if(tr<(c.acquisition==='auction'?55:45))return ng('地域の信頼が足りません（農地の取得には平均信頼'+(c.acquisition==='auction'?55:45)+'以上）');
 const lease=!!a.lease;if(lease&&c.annual_rent==null)return ng('賃借できません');if(lease&&(m.turn%4!==0||m.turn+4>m.years*4))return ng('賃借は年初のみ可能です');
 if(c.acquisition==='auction'&&lease)return ng('入札地は購入のみです');
 const intro=(p.landIntro===m.turn?.9:1)*(p.introLand===c.id&&!lease?.9:1);const base=lease?Math.round(c.annual_rent*intro):Math.round(c.price*(1-(m.env.landDisc||0))*intro*(m.landMult||1));
 const bid=c.acquisition==='auction'?Math.round(a.bid||0):base;const pmin=m.mode?Math.round(c.price*(m.landMult||1)):c.price;if(c.acquisition==='auction'&&bid<pmin)return ng('入札額は'+pmin+'万円以上です');
 const com=m.mode?p.pend.filter(x=>x.k==='land'&&!x.lease).reduce((a,x)=>a+x.bid,0):0;if(bid+com>p.cash)return ng('資金が足りません');
 m.reqs.push({k:'land',pid:p.id,card:c.id,lease,bid,pay:bid,sure:p.introLand===c.id&&!lease});p.pend.push({k:'land',card:c.id,lease,bid});return ok('申込みました（引渡しは季節の終わり、競合時は抽選）')};
AC.sellLand=(m,p,a)=>{const idx=p.fields.map((f,i)=>f.landId===a.landId?i:-1).filter(i=>i>=0);if(!idx.length)return ng('農地がありません');
 if(idx.some(i=>p.fields[i].crop))return ng('作付け中は売却できません');const f0=p.fields[idx[0]];
 if(f0.lessor!=null)return ng('個人から借りている農地です。期限になると持ち主へ戻ります');
 if(!f0.owned){p.fields=p.fields.filter(f=>f.landId!==a.landId);return ok('賃借を終了')}
 if(m.deals&&m.deals.some(d=>d.state==='active'&&d.kind==='land'&&d.landId===a.landId&&d.lender===p.id))return ng('貸し出し中です');
 if(p.fields.length-idx.length<1)return ng('最低1haは保有します');
 const card=BY[a.landId];p.cash+=m.mode?Math.round(idx.reduce((a,i)=>a+p.fields[i].price,0)*.7):Math.round(card.price*.7);p.fields=p.fields.filter(f=>f.landId!==a.landId);
 if(!m.market.landAvail.includes(card.id)&&card.acquisition!=='initial'&&!card.inst)m.market.landAvail.push(card.id);return ok('売却しました（70%）')};
AC.strategy=(m,p,a)=>{const c=BY[a.card];if(!c||c.category!=='strategy')return ng('不正です');
 if(p.used.length>=2||p.used.includes(c.id))return ng('今季は使用できません（1季2枚まで）');
 if(p.ap<c.ap)return ng('行動力が足りません');if(p.cash<c.cost)return ng('資金が足りません');
 let tgt=a.target;if(c.target==='land'&&!(p.fields[tgt]&&!p.fields[tgt].crop))return ng('空き圃場を指定してください');
 if(c.target==='crop'&&!BY[tgt])return ng('作物を指定してください');
 p.ap-=c.ap;p.cash-=c.cost;p.annual-=c.cost;p.stats.cost+=c.cost;p.used.push(c.id);
 let agreed=true;if(c.requires_agreement){const n=A.pick(m,p.nb);agreed=A.rnd(m)<.3+n.trust/150;if(!agreed){A.logp(p,m.turn,c.name+'：相手の同意が得られず不成立');return ok('相手の同意が得られませんでした')}}
 const e=c.effects;
 if(e.fertility_bonus)p.fields[tgt].fert=Math.min(5,p.fields[tgt].fert+e.fertility_bonus);
 if(e.trust_bonus)p.nb.forEach(n=>{n.trust=clamp(n.trust+e.trust_bonus,0,100);n.close=clamp(n.close+2,0,100)});
 if(e.sales_unlock){const nx=A.LADDER.find(x=>!p.unlocked.includes(x));if(nx)p.unlocked.push(nx)}
 if(e.land_introduction)p.landIntro=m.turn;
 if(c.duration_turns>0)p.actives.push({id:c.id,until:m.turn+c.duration_turns,target:tgt});
 A.logp(p,m.turn,c.name+'を実施');return ok(c.name+'を実施')};
AC.business=(m,p,a)=>{const c=BY[a.card];if(!c||c.category!=='business'||p.biz[c.id])return ng('取得できません');
 if(c.cost>p.cash)return ng('資金が足りません');p.cash-=c.cost;p.biz[c.id]=m.turn;A.logp(p,m.turn,c.name+'を開業');return ok(c.name+'を開業')};
AC.sellBiz=(m,p,a)=>{if(!p.biz[a.card])return ng('未所有');p.cash+=Math.round(BY[a.card].cost*.6);delete p.biz[a.card];return ok('売却しました')};
AC.borrow=(m,p,a)=>{const t=A.LOANS.find(x=>x[0]===a.loan),amt=Math.round(a.amount);if(!t||!(amt>0))return ng('不正です');
 if(amt+p.loans.filter(l=>l.id===t[0]).reduce((x,l)=>x+l.bal,0)>t[2]*(m.mode?Math.max(1,A.net(m,p)/6000):1))return ng('上限を超えています');
 if(A.debt(p)+amt>Math.max(500,A.net(m,p)*1.5))return ng('与信枠を超えています');if(t[0]==='emergency'&&p.cash>=500)return ng('緊急資金は現金500万円未満のとき');
 if(m.turn+t[4]*4>m.years*4+8&&false)return ng('期間');
 p.loans.push({id:t[0],bal:amt,rate:t[3],due:Math.min(m.years*4,m.turn+t[4]*4)});p.cash+=amt;return ok(amt+'万円を借入')};
AC.repay=(m,p,a)=>{const l=p.loans[a.idx],amt=a.amount;if(!l||!(amt>0)||amt>l.bal+1e-9||amt>p.cash)return ng('不正です');l.bal-=amt;p.cash-=amt;p.loans=p.loans.filter(x=>x.bal>1e-8);return ok('返済しました')};
AC.trade=(m,p,a)=>{const f=m.stocks.find(x=>x.id===a.firm),q=a.q;if(!f||!Number.isInteger(q)||!q||q%100)return ng('100株単位で指定します');
 const held=p.stocks[f.id]||0,pending=m.orders.filter(o=>o.pid===p.id&&o.firm===f.id).reduce((x,o)=>x+o.q,0);
 if(held+pending+q<0||held+pending+q>100000)return ng('保有数が範囲外です');
 m.orders.push({pid:p.id,firm:f.id,q});return ok('注文を受け付けました（季節の終わりに同時約定）')};
AC.cancelOrders=(m,p)=>{m.orders=m.orders.filter(o=>o.pid!==p.id);return ok()};
AC.policy=(m,p,a)=>{const f=m.stocks.find(x=>x.id===a.firm);if(!f||(p.stocks[f.id]||0)<=50000||!['normal','research','margin'].includes(a.policy))return ng('経営権が必要です');f.pol[p.id]=a.policy;return ok('経営方針を変更')};
AC.sellPlan=(m,p,a)=>{const l=(a.order||[]).filter(x=>p.unlocked.includes(x)&&BY[x]&&BY[x].pricing!=='fixed');if(!l.length)return ng('販売先が不正です');p.sell=l.slice(0,4);return ok('販売先を設定')};
const COMM={visit:[1,0],help:[2,0],gift:[1,20],donate:[1,50],contract:[2,0],joint:[1,0],ship:[1,0],lend:[1,8]};
const NEEDTR={joint:50,ship:55,lend:60,contract:65};
AC.community=(m,p,a)=>{const n=p.nb[a.nb],k=COMM[a.action];if(!n||!k)return ng('不正です');if(p.ap<k[0])return ng('行動力が足りません');if(p.cash<k[1])return ng('資金が足りません');if(n.last===m.turn)return ng('今季はすでに交流済みです');
 if(NEEDTR[a.action]&&(n.trust<NEEDTR[a.action]||n.sus>=30||(a.action==='contract'&&m.turn+1>=m.years*4)))return ng('信頼が足りない、または警戒されています');
 if(a.action==='contract'&&p.contracts.some(x=>x.k==='work'))return ng('受託中の作業があります');
 p.ap-=k[0];p.cash-=k[1];p.annual-=k[1];n.last=m.turn;const act=a.action;
 if(act==='visit'){n.trust+=3;n.close+=5;n.sus-=2;n.mem.push('訪問')}
 else if(act==='help'){n.trust+=n.type==='veteran'?8:6;n.close+=4;n.econ+=2;n.mem.push('共同作業')}
 else if(act==='gift'){n.gifts++;n.trust+=Math.max(0,5-n.gifts);n.sus+=2*n.gifts;n.close+=2;n.mem.push('贈答')}
 else if(act==='donate'){n.trust+=4;n.econ+=3;n.mem.push('寄付')}
 else if(act==='joint'||act==='ship'||act==='lend'){if(!p.coop||p.coop.turn!==m.turn)p.coop={turn:m.turn,buy:0,ship:0,lend:0};
  p.coop[act==='joint'?'buy':act]++;n.trust+=2;n.close+=3;n.econ+=2;n.mem.push(act==='joint'?'共同購入':act==='ship'?'共同出荷':'農機借用')}
 else{p.contracts.push({k:'work',nb:a.nb,due:m.turn+1});n.econ+=3;n.trust+=1}
 for(const x of['trust','close','econ','sus','jeal'])n[x]=clamp(n[x],0,100);if(n.mem.length>6)n.mem.shift();
 return ok(n.name+'と交流しました')};
AC.contract=(m,p,a)=>{const ch=BY[a.ch],c=BY[a.crop];if(!ch||ch.category!=='sales'||ch.pricing!=='fixed'||!c||c.category!=='crop')return ng('不正な契約です');
 if(!p.unlocked.includes(ch.id)&&!A.BASE_CH.includes(ch.id))return ng('この販路は未開拓です');const q=+a.tonnes,due=a.due;
 if(!(q>0)||!Number.isInteger(due)||due<=m.turn||due>=m.years*4)return ng('数量または納期が不正です');
 const r=ch.requirements||{};if(r.quality_required&&p.fields.every(f=>!f.crop&&!p.inv.length)&&false)return ng('');
 if(r.trust_required&&A.trust(p)<60)return ng('地域の信頼60以上が必要です');
 const key=due+':'+ch.id;m.cu=m.cu||{};const used=m.cu[key]||0,cap=ch.capacity_t_per_turn;if(cap!=null&&used+q>cap)return ng('その納期の枠が不足しています（残り'+(cap-used)+'t）');
 if(p.contracts.filter(x=>x.k==='sale').length>=6)return ng('契約は6件までです');
 m.cu[key]=used+q;const price=T.PRICE[cidx(c.id)]/10*ch.price_multiplier*(1+m.env.cprem+A.chBonus(m,p,ch.id)+.06*clamp((A.trust(p)-55)/35,0,1));
 p.contracts.push({k:'sale',ch:ch.id,crop:c.id,q,due,price:+price.toFixed(3)});return ok('契約を結びました（単価'+price.toFixed(1)+'万円/t）')};
AC.opp=(m,p,a)=>{const o=m.env.opp;if(!o||p.oppDone===m.turn)return ng('参加できません');if(p.ap<o.ap||p.cash<o.cost)return ng('行動力か資金が足りません');
 p.ap-=o.ap;p.cash-=o.cost;p.oppDone=m.turn;if(o.tr)p.nb.forEach(n=>n.trust=clamp(n.trust+o.tr,0,100));if(o.lb)A.addFx(p,'lb',o.lb[0],m.turn+o.lb[1]);return ok(o.name)};
AC.choose=(m,p,a)=>{const o=p.offer;if(!o||o.done)return ng('対応する出来事はありません');const ev=A.PERSONAL[o.id],opt=ev[a.opt==='b'?'b':'a'];
 if(p.cash+opt.c<0)return ng('資金が足りません');A.applyChoice(m,p,opt,o.id);o.done=a.opt==='b'?'b':'a';return ok(opt.t)};
A.applyChoice=function(m,p,o,id){
 p.cash+=o.c;p.annual+=o.c;if(o.c<0)p.stats.cost-=o.c;if(o.tr)p.nb.forEach(n=>n.trust=clamp(n.trust+o.tr,0,100));
 if(o.invLoss)p.inv.forEach(l=>l.t*=1-o.invLoss);if(o.stOut)p.storOut=m.turn+o.stOut;
 if(o.ap)p.apNext=(p.apNext||0)+o.ap;if(o.lab)A.addFx(p,'lb',o.lab/Math.max(1,A.laborHave(m,p)),m.turn+1);
 if(o.n){const n=p.nb[o.n[0]];n.close=clamp(n.close+o.n[1],0,100);n.econ=clamp(n.econ+o.n[2],0,100);n.sus=clamp(n.sus+o.n[3],0,100);n.jeal=clamp(n.jeal+o.n[4],0,100)}
 if(o.land){const lc=A.LANDS.find(l=>l.region===A.REGIONS[p.region]&&l.acquisition==='initial');const card={area_ha:o.land.ha,region:A.REGIONS[p.region],effects:{},price:o.land.price,id:'ev'+id};
  if(p.fields.length+o.land.ha<=A.cap(m,p,'ha'))A.addLand(p,card,!!o.land.lease,m.turn,o.land)}
 if(o.renew){const f=p.fields.filter(x=>x.lease).sort((a,b)=>a.lease-b.lease)[0];if(f)p.fields.filter(x=>x.landId===f.landId).forEach(x=>x.lease+=4)}
 if(o.giveLease){const f=p.fields.find(x=>x.lease&&!x.crop);if(f)p.fields=p.fields.filter(x=>x.landId!==f.landId)}
 if(o.quit&&p.staff.length&&A.rnd(m)<o.quit)p.staff.pop();if(o.raise)p.staffRaise=(p.staffRaise||1)*1.05;
 if(o.hire&&p.cash>=BY[o.hire].cost/4&&p.staff.length<A.cap(m,p,'staff'))p.staff.push({id:o.hire,t0:m.turn});
 if(o.lb)A.addFx(p,'lb',o.lb[0],m.turn+o.lb[1]+1);if(o.lm)A.addFx(p,'lm',o.lm,m.turn+1);
 if(o.chb)A.addFx(p,'chb',o.chb[1],m.turn+o.chb[2]);if(o.chb)p.fxs[p.fxs.length-1].chs=o.chb[0];
 if(o.ls)A.addFx(p,'ls',o.ls[0],m.turn+o.ls[1]);if(o.cprem)p.cpremNext=o.cprem;
 if(o.delay)p.delay=o.delay;if(o.risk&&A.rnd(m)<.3){const rk=Math.round(o.risk*(1-A.eff(m,p,'failure_damage_reduction')));p.cash-=rk;p.annual-=rk}
 if(o.mach&&!p.machines.some(x=>x.id===o.mach)){const c=BY[o.mach];p.machines.push({id:c.id,cost:c.cost,t0:m.turn-4,upkeep:c.upkeep,effect:c.effect,value:c.value,crop:c.crop})}
 if(o.tmpMach)p.tmp.push({id:o.tmpMach[0],until:m.turn+o.tmpMach[1]});
 if(o.upk)p.upkMult=(p.upkMult||1)*o.upk;
 if(o.loan){p.loans.push({id:'event',bal:o.loan[0],rate:o.loan[1],due:Math.min(m.years*4,m.turn+o.loan[2])});p.cash+=o.loan[0]}
 if(o.refi){p.loans.forEach(l=>{l.due+=4;l.rate+=.003})}
 if(o.rateUp)p.rateUp={v:o.rateUp[0],until:m.turn+o.rateUp[1]};if(o.loanRate)p.loans.forEach(l=>l.rate=Math.max(.005,l.rate+o.loanRate[0]));
 if(o.buyStake){const f=A.pick(m,m.stocks),q=5000,cost=q*f.price*(1-o.buyStake)/10000;if(p.cash>=cost){p.cash-=cost;p.stocks[f.id]=(p.stocks[f.id]||0)+q}}
 if(o.sellPrem){const hs=Object.entries(p.stocks).filter(([k,v])=>v>0);if(hs.length){const [k,v]=hs[0],f=m.stocks.find(x=>x.id===k),q=Math.min(v,5000);p.cash+=q*f.price*(1+o.sellPrem)/10000;p.stocks[k]-=q}}
 if(o.sellBiz){const k=Object.keys(p.biz)[0];if(k){p.cash+=Math.round(BY[k].cost*.6);delete p.biz[k]}}
 A.logp(p,m.turn,'出来事: '+A.evName(id)+'→'+o.t)};
})();
