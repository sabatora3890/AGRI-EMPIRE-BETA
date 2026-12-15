(function(){const A=globalThis.AGRI,BY=A.BY,T=A.T,clamp=A.clamp,cidx=A.cidx;
// ================================================================
// BOT: プレイヤーと同じ行動API(A.act)・同じ資金/AP・公開情報のみで判断する。
//  - 実現した天候/病害虫・他者の資産/在庫/注文・乱数状態は参照できない(facade に存在しない)。
//  - 乱数は BOT 専用(p.rs)。試合の乱数列を消費しない。
// ================================================================
A.prnd=function(p){let t=p.brs=(p.brs+0x6D2B79F5)|0;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};
A.facade=function(m,pid){const E=m.env;const env=Object.assign({},E);delete env.w;delete env.pest;delete env.disease;
 return {turn:m.turn,years:m.years,env,lab:m.lab,market:m.market,params:m.params,
  stocks:m.stocks.map(f=>({id:f.id,name:f.name,price:f.price,base:f.base,div:f.div,sector:f.sector,earn:f.earn||1,mult:f.mult,hist:f.hist.slice(-12),pol:f.pol,owner:f.owner==null?null:f.owner,earnAvg:f.earnAvg||1})),
  players:m.players.map(q=>q.id===pid?q:{id:q.id,name:q.name,type:q.type})}};
A.view=function(m,pid){const E=m.env,s=m.turn%4,M=A.facade(m,pid);
 return {M,turn:m.turn,season:s,years:m.years,last:m.years*4,events:E.ev,dm:E.dm.slice(),sup:m.supPrev.slice(),mac:Object.assign({},E.mac),cost:E.cost,cap:E.cap,
  landAvail:m.market.landAvail.slice(),landDisc:E.landDisc,opp:E.opp,hireStock:T.LAB_STOCK,
  evSt:E.ev.flatMap(i=>(A.EV[i]&&A.EV[i].st)||[]),
  stocks:M.stocks,news:m.news.slice(0,8),ranking:A.ranking(m).map(r=>({id:r.id,name:r.name,net:r.net})),me:m.players[pid]}};
const PRIOR=A.PRIOR=[ // 戦略の志向。成果は設定せず、評価式の入力(志向)だけを変える
 {name:'堅実農家',rk:0.9,expand:.7,house:.3,biz:.3,inv:.08,comm:.5,rice:.35,staff:1,ma:0,reserve:1.2},
 {name:'若手起業家',rk:0.25,expand:.5,house:.4,biz:.45,inv:.1,comm:.3,rice:0,staff:.7,ma:0,reserve:.9},
 {name:'投資家',rk:0.5,expand:.35,house:.3,biz:.2,inv:.45,comm:.25,rice:0,staff:.6,ma:0,reserve:1},
 {name:'地域協調',rk:0.8,expand:.5,house:.2,biz:.4,inv:.06,comm:1,rice:.2,staff:1,ma:0,reserve:1.2},
 {name:'施設園芸',rk:0.35,expand:.35,house:1,biz:.3,inv:.1,comm:.25,rice:0,staff:.8,ma:0,reserve:1},
 {name:'大規模稲作',rk:1,expand:.9,house:0,biz:.2,inv:.06,comm:.35,rice:1,staff:1,ma:0,reserve:1.1},
 {name:'企業買収',rk:0.5,expand:.3,house:.2,biz:.2,inv:.3,comm:.2,rice:0,staff:.6,ma:1,reserve:.9}];
A.STYLES=PRIOR.map(x=>x.name);A.NSTYLE=PRIOR.length;
const CROPS=A.CROPS,INPUTS=A.CARDS.filter(c=>c.category==='input'),VARS=A.CARDS.filter(c=>c.category==='variety');
const SHARE={planting_labor:.25,harvest_labor:.35,spray_labor:.15,shipping_labor:.15};
const SC=(c,a)=>a.category==='input'&&a.effect==='yield'?Math.min(.65,300/c.revenue*.55):a.category==='variety'&&(a.effect==='yield'||a.effect==='price')?Math.min(.5,300/c.revenue*.5):1;
function labFactor(p,cid){const g=p.machines.concat(p.tmp.map(t=>BY[t.id]));const gen=Math.min(0,...g.filter(x=>x.effect==='labor'&&!x.crop).map(x=>x.value));let sp=0,cm=0;
 for(const x of g){const k=SHARE[x.effect];if(k&&!x.crop)sp+=x.value*k;if(x.crop===cid){if(x.effect==='labor')cm+=x.value;else if(k)cm+=x.value*k}}return Math.max(.2,1+gen+sp+cm)}
function itemGain(c,a,s,rem){const j=cidx(c.id),rev=c.revenue,dur=c.turns,v=a.value;
 const risk=k=>{let r=0;for(let q=0;q<dur;q++){const ss=(s+q)%4;r+=k==='heat'?(ss===1?.12*T.HEAT[j]:0):k==='cold'?((ss===0||ss===3)?.12*T.COLD[j]:0):k==='pest'?T.PPEST[ss]*T.PD[j]:k==='disease'?T.PDIS[ss]*T.DD[j]:0}return r*rev};
 switch(a.effect){case'yield':case'price':return v*SC(c,a)*rev*.9;case'labor':return 0;case'heat':case'cold':case'pest':case'disease':return -v*risk(a.effect);
  case'heat_pest':return -v*.5*(risk('heat')+risk('pest'));case'drought':return s<=1?-v*.1*.22*rev:0;case'flood':return -v*.15*.2*rev;case'fertility':return v*.02*rev*Math.min(2,rem/c.turns)*.8;case'physiological':return -v*.03*rev;default:return 0}}
// 労働1単位の限界費用(万円/季): 余剰があれば低く、なければ市場賃金
// 労力の影子価格: 不足時は収量が have/need に比例して落ちるので、1単位の不足は「1単位当たりの粗利」を失う
function labPrice(M,p){const have=A.laborHave(M,p),need=A.laborNeed(M,p);if(have>=need*1.02)return 1.2;
 const ha=Math.max(1,p.fields.length),t=Math.max(1,M.turn),pph=M.turn<4?350:clamp((p.stats.rev-p.stats.cost)/ha/t*4/3,150,700);
 return clamp(pph*ha/Math.max(need,1)*.7,Math.max(2,A.wageMult(M,p)*4),35)}
function cropPlan(V,p,f,S,wl,cashLeft,mg){if(globalThis.DBGCP)return cropPlan2(V,p,f,S,wl,cashLeft,mg);return cropPlan2(V,p,f,S,wl,cashLeft,mg)}
function cropPlan2(V,p,f,S,wl,cashLeft,mg){
 const s=V.season,M=V.M,rem=V.last-V.turn;let best=null;
 for(const c of CROPS){if(!c.seasons.includes(s)||V.turn+c.turns>V.last)continue;if(f.lease&&V.turn+c.turns>f.lease)continue;
  if(T.FAC_CROPS.has(c.id)&&!f.house)continue;
  if(S.rice>=.8&&s===3&&c.turns>=3&&!f.house&&c.id!=='C012')continue; // 稲作専業: 冬に3季かかる作物で春の田植えを塞がない
  const j=cidx(c.id),dur=c.turns,hy=f.house?T.HOUSE[f.house].y*(1+(f.eff.greenhouse_yield_pct||0)/100):1;
  let cost=c.cost*(c.id==='C012'?1-A.riceScale(p,1):1),gain=0,slots=new Set();const cand=[];
  for(const a of INPUTS){const g=itemGain(c,a,s,rem),net=g-a.cost*(1-A.eff({turn:V.turn},p,'input_discount'));if(net>a.cost*.25)cand.push([net,a])}
  cand.sort((x,y)=>y[0]-x[0]);const items=[];for(const [net,a] of cand){if(slots.has(a.slot))continue;slots.add(a.slot);items.push(a.id);cost+=a.cost;gain+=net+a.cost}
  let variety=null,vb=0;for(const v of VARS.filter(x=>x.crop===c.id&&x.effect!=='waste')){const g=itemGain(c,v,s,rem)-v.cost;if(g>vb&&g>v.cost*.3){vb=g;variety=v.id}}
  if(variety){const v=BY[variety];cost+=v.cost;gain+=vb+v.cost}
  const ry=c.id==='C012'?(f.eff.rice_yield_pct||0)/100:0;
  const own=p.fields.reduce((a,x)=>a+(x.crop&&cidx(x.crop.id)===j?BY[x.crop.id].revenue:0),0),ef=clamp(V.dm[j]-T.SAT*(V.sup[j]*.9+own*2)/T.MKT(j),.45,1.5); // 限界収入: 自分の出荷が増えるほど自分の価格も下がる
  const rev=(c.id==='C020'&&s===3?.6:1)*c.revenue*ef*.9*hy*(1+ry-A.rotPen(f,c.id)+(f.eff.yield_pct||0)/100)*mg.eff+gain*.5;
  const lab=c.labor*labFactor(p,c.id)*(1+(f.eff.labor_pct||0)/100)*dur*wl;
  const riceAdj=c.id==='C012'?(30+S.rice*30+A.riceSub(M,p,1)-(p.machines.some(x=>x.id==='M023')?0:rev*.035)):0; // 交付金と乾燥調製費は全員に同じ規則で掛かる
  const travel=rev*mg.travel;
  // 期待利益から、天候被害に対するぶれ(危険度)を志向(rk)の分だけ差し引く。全員が同じ式で、危険を嫌う度合いだけが違う
  const sens=(T.HEAT[j]+T.COLD[j])/2,expo=rev*.09*sens*(f.house?1-T.HOUSE[f.house].prot:1);
  let prof=(rev+riceAdj-cost-lab-travel-S.rk*expo)/dur;
  if(cost>cashLeft)continue;
  if(globalThis.DBGCP)globalThis.DBGCP.push([c.name,Math.round(prof),Math.round(rev),Math.round(cost),Math.round(lab)]);const bonus=(c.id==='C012'&&S.rice>=.8)?Math.max(60,Math.abs(prof)*.5):0; // 稲作専業の方針: 機械・貯蔵・受託を前提に、春の圃場は稲を優先して回す(方針としての選択。損益の式は全員共通)
  if(!best||prof+bonus>best.prof+(best.bonus||0))best={c,items,variety,prof,cost,bonus}}
 return best}
A.botTurn=function(m,pid){
 if(m.mode)return A.longBot(m,pid);
 const V=A.view(m,pid),M=V.M,p=m.players[pid],S=PRIOR[p.style%PRIOR.length],act=a=>A.act(m,pid,a),rem=V.last-V.turn,B=(p.bot=p.bot||{gap:0,roi:{}});
 const P=()=>m.players[pid];
 // --- 個人イベント: 目先の損益と地域関係・資産価値の総合評価 ---
 if(p.offer&&!p.offer.done){const ev=A.PERSONAL[p.offer.id],val=o=>o.c+(o.tr||0)*(A.trust(p)<70?9:4)*(.5+S.comm*.5)+(o.land?o.land.ha*70:0)+(o.lb?60:0)+(o.chb?45:0)+(o.ap?o.ap*35:0)+(o.mach?70:0)+(o.upk?40:0)-(o.quit?o.quit*80:0)-(o.risk?o.risk*.3:0)-(o.invLoss?o.invLoss*p.inv.reduce((s,l)=>s+l.t*T.PRICE[cidx(l.c)]/10,0):0)-(o.stOut?o.stOut*15:0)-(o.rateUp?o.rateUp[0]*A.debt(p)*o.rateUp[1]/4:0);
  let pick=val(ev.b)>val(ev.a)?'b':'a';if(pick==='b'&&p.cash+ev.b.c<T.BUFFER*.8)pick='a';act({type:'choose',opt:pick})}
 if(V.opp&&p.ap>=V.opp.ap&&p.cash>V.opp.cost+800&&(V.opp.lb||V.opp.tr))act({type:'opp'});
 const net=A.net(M,p),debt=A.debt(p);
 // --- 経営危機: 再建モード(投資停止・条件変更・不要資産の整理・信頼回復) ---
 const crisis=!!p.crisis||(p.cash<T.BUFFER&&debt>0&&rem>1);
 if(crisis){rebuild(m,pid,V,p,S,act);}
 // --- 資金繰り ---
 else if(p.cash<500&&rem>2&&debt<2500)act({type:'borrow',loan:'operating',amount:Math.round(Math.max(400,800-p.cash))});
 strat(m,pid,V,p,S,crisis);
 const mg=A.mgmt(M,P()),wl=labPrice(M,P());
 if(!crisis){investFarm(m,pid,V,S,rem,mg,wl);investHouse(m,pid,V,S,rem,wl);business(m,pid,V,S,rem);machines(m,pid,V,S,rem,wl)}
 // --- 作付け ---
 const reserve=Math.max(150,Math.round(wage(p)*.6));
 for(let i=0;i<P().fields.length;i++){const f=P().fields[i];if(f.crop)continue;const pl=cropPlan(V,P(),f,S,wl,P().cash-reserve,A.mgmt(M,P()));if(!pl||pl.prof<=0)continue;
  act({type:'plant',field:i,crop:pl.c.id,variety:pl.variety,items:pl.items})}
 staffing(m,pid,V,S,rem,crisis);
 community(m,pid,V,S,crisis);sales(m,pid,V,S);contracts(m,pid,V,S);
 if(!crisis){invest(m,pid,V,S,rem,net);if(S.ma&&!p.noMA)acquire(m,pid,V,S,rem,net)}
 act({type:'end'})};
function wage(p){return p.staff.reduce((a,x)=>a+BY[x.id].cost/4,0)}
// ---------------- 労働力 ----------------
function staffing(m,pid,V,S,rem,crisis){const act=a=>A.act(m,pid,a),M=V.M,p=m.players[pid];
 // 不足が続く場合は常勤を採用(成長・安定供給・採用難の影響を受けない)。季節雇用は繁忙期の調整弁。
 let need=A.laborNeed(M,p),have=A.laborHave(M,p);const gap=Math.max(0,need-have);p.bot.gap=.6*p.bot.gap+.4*gap;
 if(!crisis&&rem>=3&&p.bot.gap>6&&p.staff.length<12&&p.cash>T.BUFFER+300){
  const mg=A.mgmt(M,p);const opts=['L002','L003','L004','L005','L009','L010','L007','L008','L006'].filter(id=>{
   if(id==='L006')return mg.excess>=3;if(id==='L007')return p.fields.some(f=>f.crop&&f.crop.id==='C012')&&S.rice>0;if(id==='L008')return p.fields.some(f=>f.house)&&S.house>0;if(id==='L010')return p.fields.length>=6&&rem>=8;return true});
  let best=null;for(const id of opts){const c=BY[id];const unit=c.cost/4/c.labor;if(!best||unit<best[0])best=[unit,id]}
  if(best&&best[0]<A.wageMult(M,p)*4*1.1)act({type:'hirePerm',card:best[1]})}
 // 季節雇用: 労働1あたりの費用が市場賃金で割に合う範囲
 for(let g=0;g<16;g++){need=A.laborNeed(M,m.players[pid]);have=A.laborHave(M,m.players[pid]);if(have>=need*.97)break;const gapv=need-have;let best=null;
  for(const c of ['L011','L012','L013','L014','L015']){if(A.hireStock(M,m.players[pid],c)<=0)continue;const cc=BY[c],eff=Math.min(cc.labor,gapv+cc.labor*.3),u=A.hireCost(M,m.players[pid],c)/eff;if(!best||u<best[0])best=[u,c]}
  if(!best||best[0]>10)break;if(!act({type:'hire',card:best[1]}).ok)break}}
// ---------------- 農地・施設・機械・事業 ----------------
function farmPPHa(p,V){const ha=Math.max(1,p.fields.length),t=Math.max(1,V.turn/4);const r=(p.stats.rev-p.stats.cost)/ha/t;return V.turn<4?350:clamp(r,150,900)}
function investFarm(m,pid,V,S,rem,mg,wl){const act=a=>A.act(m,pid,a),p=m.players[pid],M=V.M;
 if(rem<5||p.fields.length>=30||A.trust(p)<45)return;
 const pph=farmPPHa(p,V),buf=1000+wage(p)*3;const reg0=p.region;
 let best=null;for(const l of A.LANDS){if(l.acquisition==='initial'||!V.landAvail.includes(l.id))continue;if(l.acquisition==='auction'&&A.trust(p)<55)continue;
  const e=l.effects,ha=l.area_ha,price=Math.round(l.price*(1-(V.landDisc||0))*(p.introLand===l.id?.9:1)),perHa=price/ha;
  let q=1+((e.yield_pct||0)+(e.rice_yield_pct||0)*S.rice*.8+(e.summer_yield_pct||0)*.4+(e.greenhouse_yield_pct||0)*S.house)/100;
  q-=(e.labor_pct||0)/100*.5;q+=(e.direct_price_pct||0)/200*S.biz+(e.direct_demand_pct||0)/300*S.biz;q-=(e.flood_damage_pct||0)/500;q+=-(e.heat_damage_pct||0)/400;
  // 管理負担の増分(分散・上限超過): 労働オーバーヘッドと管理不全による収量低下を反映
  const fake={fields:p.fields.concat(Array(ha).fill({region:A.REGIONS.indexOf(l.region),landId:l.id,eff:{},house:null})),staff:p.staff,machines:p.machines};const mg2=A.mgmt(M,fake);
  const ovr=(mg2.overLab-mg.overLab)*wl*4,effLoss=(mg.eff-mg2.eff)*pph*p.fields.length;
  const years=Math.max(.5,(V.last-V.turn-1)/4),val=(pph*q*ha-ovr-effLoss-(l.price>0?0:0))*years-price*.5;
  const hurdle=price*(.35-.15*S.expand);
  if(val>hurdle&&(!best||val/price>best.s))best={l,s:val/price,price,ha}}
 // 資金が足りないとき: 利回りが十分高く、借入後の負債が純資産に対して過大でなければ規模拡大資金を借りる(借りすぎは危機の原因になる)
 if(best&&p.cash<best.price+buf&&best.s>.45&&rem>8&&p.cash>=0){const short=Math.ceil(best.price+buf-p.cash),room=5000-p.loans.filter(l=>l.id==='expansion').reduce((x,l)=>x+l.bal,0),lim=A.net(M,p)*(.35+.25*S.expand)-A.debt(p);
  if(short>=200&&short<=room&&short<=lim)act({type:'borrow',loan:'expansion',amount:short})}
 if(best&&p.cash>=best.price+buf){const lease=S.comm>=.5&&best.l.annual_rent!=null&&V.turn%4===0&&V.turn+4<=V.last&&best.l.acquisition!=='auction'&&A.prnd(p)<.5;
  act({type:'buyLand',card:best.l.id,lease,bid:Math.round(best.l.price*(1.02+A.prnd(p)*.08))})}}
function investHouse(m,pid,V,S,rem,wl){const act=a=>A.act(m,pid,a),p=m.players[pid],M=V.M;if(rem<6)return;
 const buf=900+wage(p)*3,nH=p.fields.filter(f=>f.house).length;if(nH>=p.fields.length)return;
 const f0=p.fields.findIndex(f=>!f.crop&&!f.house&&f.owned);if(f0<0)return;
 // 施設作物(トマト/イチゴ等)の1haあたり年利益を、露地最良作物と比較して回収期間で判断
 const mgv=A.mgmt(M,p),f=p.fields[f0];let facBest=0,openBest=0;
 const ownFac=p.fields.reduce((a,x)=>a+(x.house&&x.crop&&T.FAC_CROPS.has(x.crop.id)?BY[x.crop.id].revenue:0),0)+300*(nH+1)*.5;
 for(const c of CROPS){const j=cidx(c.id),dur=c.turns;const lab=c.labor*labFactor(p,c.id)*dur*wl,efs=T.FAC_CROPS.has(c.id)?clamp(V.dm[j]-T.SAT*(V.sup[j]*.9+ownFac*2)/T.MKT(j),.45,1.5):V.dm[j],rev=c.revenue*efs*.9;const pr=(rev*(T.FAC_CROPS.has(c.id)?1.12:1)-c.cost-lab)/dur*(c.seasons.length===1?1:1);
  if(T.FAC_CROPS.has(c.id))facBest=Math.max(facBest,pr);else openBest=Math.max(openBest,pr)}
 for(const hc of ['M013','M011']){const card=BY[hc],cost=Math.round(card.cost*(1+(f.eff.facility_cost_pct||0)/100)*(1-A.synergy(M,p,0)));if(p.cash<cost+buf)continue;
  const yg=hc==='M013'?1.25:1.12,perYear=Math.max(facBest*yg,openBest*yg)*3.2-openBest*3.2-card.upkeep-T.HEATC[hc]*V.mac.fuel*.9;const payback=cost/Math.max(1,perYear),horizon=(V.last-V.turn)/4;
  const limit=.45+.5*S.house;if(perYear>0&&payback<horizon*limit&&A.prnd(p)<.35+.6*S.house){if(act({type:'buildHouse',field:f0,card:hc}).ok)return}}}
function machines(m,pid,V,S,rem,wl){const act=a=>A.act(m,pid,a),p=m.players[pid],M=V.M;const buf=1000+wage(p)*3;if(rem<6)return;
 const nF=p.fields.length,need=A.laborNeed(M,p),riceHa=p.fields.filter(f=>f.owned&&(f.eff.rice_yield_pct||0)>=0).length*Math.min(1,S.rice+.0);
 const riceSh=Math.min(1,p.fields.filter(f=>f.crop&&f.crop.id==='C012').length/Math.max(1,nF)+S.rice*.6);
 const labYear=wl*4,remY=rem/4;
 for(const c of A.CARDS.filter(x=>x.category==='equipment'&&!/^M01[1-4]$/.test(x.id)&&!p.machines.some(y=>y.id===x.id))){
  if(p.cash<c.cost+buf+300)continue;let gain=0;const base=need;
  const sh=SHARE[c.effect];
  if(c.effect==='labor'&&!c.crop)gain=-c.value*base*labYear*remY;
  else if(sh&&!c.crop)gain=-c.value*sh*base*labYear*remY;
  else if(c.crop==='C012'){const rn=base*riceSh*.9;gain=c.effect==='labor'?-c.value*rn*labYear*remY:sh?-c.value*sh*rn*labYear*remY:c.effect==='price'?riceSh*nF*420*.1*remY:c.effect==='waste'?riceSh*nF*20*remY:0}
  else if(c.effect==='drought'||c.effect==='flood')gain=nF*70*remY*.08;
  else if((c.id==='M017'||c.id==='M018')&&S.rice>0)gain=riceSh*nF*25*remY;
  else if(c.id==='M019')gain=nF>=6?(nF*18+(S.biz>.5?nF*20:0))*remY:0;
  gain-=c.upkeep*remY;
  if(gain>c.cost*(.45-.1*S.expand)&&A.prnd(p)<.8){const r=act({type:'buyEquip',card:c.id,bid:Math.round(c.cost*(c.auction?1.05+.12*S.expand+.10*A.prnd(p):1.1))});if(r.ok)return}}}
function business(m,pid,V,S,rem){const act=a=>A.act(m,pid,a),p=m.players[pid];if(rem<8)return;const buf=1000+wage(p)*3; // 事業投資の基準は全員共通(Python準拠)。性格は意欲だけを変えるconst buf=1000+wage(p)*3;
 for(const c of A.CARDS.filter(x=>x.category==='business'&&!p.biz[x.id])){
  const prof=c.annual_base_net_profit?c.annual_base_net_profit:(c.id==='BUS001'?p.fields.length*40*.4:p.fields.length*45*.35)-c.annual_fixed_cost;
  const tune=c.id==='BUS005'?(.6+A.trust(p)/100*.8):1;const exp=(prof*tune*(rem/4)*.8-c.cost*.2)/c.cost;
  if(exp>.3*(1.5-S.biz*.5)&&p.cash>c.cost+buf+300&&A.prnd(p)<.35+S.biz*.4){if(act({type:'business',card:c.id}).ok)return}}}
// ---------------- 戦略カード ----------------
function strat(m,pid,V,p,S,crisis){const act=a=>A.act(m,pid,a),fresh=id=>!p.used.includes(id),rem=V.last-V.turn;const q=()=>m.players[pid];
 if(crisis){if(S.comm>.3&&fresh('STR011')&&q().ap>=1&&q().cash>150)act({type:'strategy',card:'STR011',target:null});if(fresh('STR018')&&q().ap>=1&&q().loans.length)act({type:'strategy',card:'STR018',target:null});if(fresh('STR017')&&q().ap>=2&&q().cash>200)act({type:'strategy',card:'STR017',target:null});return}
 const c0=bestCrop(p);
 if(V.turn%4===0&&q().cash>1500&&rem>=4&&fresh('STR007')&&q().ap>=2&&c0)act({type:'strategy',card:'STR007',target:c0});
 if(q().cash>900&&fresh('STR001')&&q().ap>=2&&p.fields.length>=4&&rem>=3)act({type:'strategy',card:'STR001',target:'next_crop'});
 if(p.fields.length>=8&&fresh('STR016')&&q().cash>900)act({type:'strategy',card:'STR016',target:null});
 if(p.staff.length>=2&&fresh('STR002')&&q().ap>=2&&q().cash>1000&&S.staff>=.8&&rem>=3)act({type:'strategy',card:'STR002',target:null});
 if(q().cash>1000&&fresh('STR008')&&q().unlocked.length<12&&q().ap>=2)act({type:'strategy',card:'STR008',target:null});
 if(S.comm>.7&&fresh('STR011')&&q().ap>=1&&A.trust(q())<85&&q().cash>300)act({type:'strategy',card:'STR011',target:null});
 if(S.comm>.7&&fresh('STR014')&&q().ap>=1&&q().cash>1500&&rem>=5&&V.landAvail.length)act({type:'strategy',card:'STR014',target:null});
 if(S.comm>.7&&fresh('STR009')&&q().ap>=1&&q().contracts.length)act({type:'strategy',card:'STR009',target:null});
 if(S.biz>.5&&Object.keys(q().biz).length&&fresh('STR019')&&q().ap>=1&&q().cash>800)act({type:'strategy',card:'STR019',target:null})}
function bestCrop(p){let b=null;for(const f of p.fields){if(f.crop){const c=BY[f.crop.id];if(!b||c.revenue>b[0])b=[c.revenue,c.id]}}return b&&b[1]}
// ---------------- 再建モード ----------------
function rebuild(m,pid,V,p,S,act){const q=()=>m.players[pid];
 if(q().loans.length&&q().ap>=2)act({type:'resched'});
 // 使っていない高額設備を売却して資金化
 const idle=q().machines.filter(x=>x.upkeep>=25).sort((a,b)=>b.upkeep-a.upkeep)[0];if(idle&&q().cash<400&&V.last-V.turn>=3)act({type:'sellEquip',card:idle.id});
 // 借入の返済(現金に余裕が出たら高利から)
 q().loans.slice().sort((a,b)=>b.rate-a.rate).forEach((l,i)=>{const pay=Math.min(l.bal,Math.max(0,q().cash-T.BUFFER));if(pay>50){const idx=q().loans.indexOf(l);if(idx>=0)act({type:'repay',idx,amount:pay})}});
 // 緊急の資金不足は借換え(運転資金)で凌ぐが、増やしすぎない
 if(q().cash<250&&A.debt(q())<A.net(V.M,q())*1.3&&V.last-V.turn>2)act({type:'borrow',loan:'operating',amount:400})}
// ---------------- 地域・販売・契約 ----------------
function community(m,pid,V,S,crisis){const act=a=>A.act(m,pid,a),p=m.players[pid],M=V.M;let ap=p.ap;const keep=S.comm>.7?0:crisis?1:2;
 const order=p.nb.map((n,i)=>i).sort((a,b)=>p.nb[b].trust-p.nb[a].trust);
 // 経営上の必要から行動を選ぶ(全員共通の基準。性格は実行する意欲だけを変える)
 const empty=p.fields.filter(f=>!f.crop).length,short=A.laborNeed(M,p)-A.laborHave(M,p),slack=A.laborHave(M,p)-A.laborNeed(M,p);
 const hasMach=p.machines.some(x=>(x.effect==='labor'&&!x.crop&&x.value<=-.15)||x.id==='M021'||x.id==='M022');
 const perTurnRev=p.stats.rev/Math.max(1,V.turn),s=V.season;
 let used={buy:0,ship:0,lend:0};
 for(const i of order){if(ap<=keep)break;const n=m.players[pid].nb[i];if(n.last===V.turn)continue;let a=null;
  if(n.sus>=15)a='visit';
  else if(hasMach&&slack>=A.workInfo(p).labor*.8&&n.trust>=65&&n.sus<30&&ap>=2&&V.turn+1<V.last&&(V.turn+1)%4!==3&&!p.contracts.some(c=>c.k==='work'))a='contract';
  else if(short>2&&n.trust>=60&&p.cash>200&&!used.lend&&ap>=1)a='lend';
  else if((p.plantTurn===V.turn&&p.plantSpend>=350)&&n.trust>=50&&used.buy<3&&p.cash>400&&ap>=1)a='joint';
  else if(perTurnRev>700&&n.trust>=55&&used.ship<3&&ap>=1)a='ship';
  else if(A.trust(p)<60||S.comm>.6)a=ap>=2?'help':'visit';else if(n.trust<45)a='visit';
  if(a&&A.prnd(p)<.4+S.comm*.5){if(act({type:'community',nb:i,action:a}).ok){ap=m.players[pid].ap;if(a==='lend')used.lend=1;if(a==='joint')used.buy++;if(a==='ship')used.ship++}}}}
function sales(m,pid,V,S){const act=a=>A.act(m,pid,a),p=m.players[pid],M=V.M;
 const cands=p.unlocked.map(id=>BY[id]).filter(c=>c.pricing!=='fixed');
 const sc=c=>{const tr=A.transport(M,p,c);return c.price_multiplier*(1-(c.fee_pct||0)/100)-tr/22};
 // 直売所・道の駅は枠が小さいため先頭に置き、余りを卸売へ流す
 cands.sort((a,b)=>sc(b)-sc(a));act({type:'sellPlan',order:cands.map(c=>c.id).slice(0,4)})}
function contracts(m,pid,V,S){const act=a=>A.act(m,pid,a),p=m.players[pid],M=V.M;
 if(V.turn+2>=V.last||p.contracts.filter(x=>x.k==='sale').length>=(S.comm>.7?4:S.biz>.5?3:1))return;
 const fixed=p.unlocked.map(id=>BY[id]).filter(c=>c.pricing==='fixed'&&(!c.requirements||!c.requirements.trust_required||A.trust(p)>=60));if(!fixed.length)return;
 for(const f of p.fields){if(!f.crop||f.crop.left>3||f.crop.t0===undefined)continue;const c=BY[f.crop.id],due=V.turn+f.crop.left-0;if(due>=V.last||due<=V.turn)continue;
  const t=Math.floor(c.revenue*10/T.PRICE[cidx(c.id)]*.55);if(t<1)continue;
  let best=null;for(const ch of fixed){if(ch.capacity_t_per_turn!=null&&ch.capacity_t_per_turn<t)continue;const price=T.PRICE[cidx(c.id)]/10*ch.price_multiplier*(1-(ch.fee_pct||0)/100)-A.transport(M,p,ch);if(!best||price>best[0])best=[price,ch]}
  const spot=T.PRICE[cidx(c.id)]/10*1.0;if(best&&best[0]>spot*1.12&&A.prnd(p)<.6){if(act({type:'contract',ch:best[1].id,crop:c.id,tonnes:t,due}).ok)return}}}
// ---------------- 株式(投資家)・企業買収 ----------------
// 公開情報: 株価・業績指数・企業価値の目安(base)・ニュース(mult)・配当利回り・値動き。
function fairValue(f){return f.base*Math.pow(f.earn,.6)}
function invest(m,pid,V,S,rem,net){const act=a=>A.act(m,pid,a),p=m.players[pid];
 const reserve=(1300+wage(p)*3)*S.reserve;let cash=p.cash;const hold={};let tot=0;
 for(const f of V.stocks){const h=(p.stocks[f.id]||0);hold[f.id]=h;tot+=h*f.price/10000}
 const cap=net*S.inv;
 for(const f of V.stocks){if(f.owner!=null&&f.owner!==pid)continue;const h=hold[f.id],fv=fairValue(f),exp=fv*f.mult/f.price-1; // 期待リターン(ニュースの未織込み分を含む)
  const yld=f.base*f.div*(f.earnAvg||1)/f.price,mom=f.hist.length>3?f.price/f.hist[f.hist.length-4]-1:0;
  const score=exp+yld*Math.min(4,Math.max(0,rem/4))*.5-.012; // 往復手数料0.4%+リスクプレミアム
  if(h>0){const sellLine=rem<=1?-1:.03;
   if(f.owner===pid)continue; // 経営権は保持
   if(score<-sellLine||(exp<-.04&&mom>.10)){const q=Math.min(h,Math.max(100,Math.round(h*.6/100)*100));act({type:'trade',firm:f.id,q:-q});tot-=q*f.price/10000}}
  else if(score>.05&&rem>1&&tot<cap&&S.inv>.05){const room=Math.min(cap-tot,(cash-reserve)*.45);const q=Math.floor(room*10000/(f.price*1.08)/100)*100;if(q>=100){if(act({type:'trade',firm:f.id,q}).ok){cash-=q*f.price/10000;tot+=q*f.price/10000}}}}}
// 企業買収型: 自農場の支出構造に合う企業を選び、段階的に買い増して経営権を取得。方針を選び、リスクと維持費を負う。
function acquire(m,pid,V,S,rem,net){const act=a=>A.act(m,pid,a),p=m.players[pid],M=V.M;
 const own=V.stocks.find(f=>f.owner===pid);
 if(own){ // 経営方針の選択(借入・現金・企業の状態で切替)
  const pol=own.pol[pid],pv=A.mnaPreview(m,p,own.id),yy=rem/4,val=k=>pv.pols[k].net*yy+50100*own.price/10000*(Math.pow(1+pv.pols[k].growth,k==='research'?Math.max(0,yy-.5):yy)-1),want=A.debt(p)>1500||p.cash<900?'margin':['normal','research','margin'].sort((a,b)=>val(b)-val(a))[0];if(pol!==want)act({type:'policy',firm:own.id,policy:want});return}
 if(rem<7||p.crisis)return;
 // 候補: 経営権が空いていて、事業との相乗効果(支出比率)が高く、割安なもの
 const spend=[p.stats.cost*.15,wage(p)*4+p.stats.cost*.2,p.stats.cost*.15,p.stats.cost*.1,p.stats.rev*.1,p.stats.rev*.08,p.machines.length*30+40,A.debt(p)*.05];
 // 期待利益(保有期間): 配当+相乗効果+企業価値の成長+割安是正 − 取得プレミアム5% − 統合費用12% − 維持費 − 借入利息
 const yrs=rem/4;let best=null;for(const f of V.stocks){if(f.owner!=null)continue;const pv=A.mnaPreview(m,p,f.id);if(!pv)continue;
  const mis=Math.max(-.1,Math.min(.1,fairValue(f)*f.mult/f.price-1))*pv.stake;
  for(const k of ['normal','research','margin']){const x=pv.pols[k],ey=k==='research'?Math.max(0,yrs-.5):yrs; // 研究開発は成長が2季後から
   const gain=(x.net-pv.interest)*yrs-pv.prem-pv.integ+pv.stake*(Math.pow(1+x.growth,ey)-1)+mis,score=gain/Math.max(1,pv.stake);
   if(!best||score>best.s)best={f,s:score,val:pv.stake}}}
 if(!best||best.s<.08)return;const f=best.f,h=p.stocks[f.id]||0,need=50100-h,price=f.price;
 // 買収資金: 手元資金+拡大資金(借入上限内)。統合費用12%と維持費も見込む
 const total=need*price/10000*(1+.5*Math.min(.3,need/100000*m.params.impact)+.01)+50100*price/10000*T.INTEG;const room=p.cash-(900+wage(p)*3);
 if(total>room-500||A.debt(p)>1000||V.turn<3)return; // 農場への投資が先。買収は余剰資金だけで行い、借入には頼らない
 const q=need;act({type:'trade',firm:f.id,q:Math.ceil(q/100)*100})}
})();
