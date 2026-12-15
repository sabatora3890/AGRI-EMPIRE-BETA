(function(){const A=globalThis.AGRI,BY=A.BY,T=A.T,clamp=A.clamp,cidx=A.cidx;
const REMOTE=new Set(['SL002','SL003','SL007','SL010','SL014']);
const cev=(m,e)=>{e.t=m.turn;(m.cev=m.cev||[]).push(e)}; // 対戦結果の記録(結果に影響しない)
const SALES=A.CARDS.filter(c=>c.category==='sales');
const hasM=(p,id)=>p.machines.some(x=>x.id===id);
const storageCap=p=>hasM(p,'M018')?150:hasM(p,'M017')?50:0;
// ===== 販路の条件と単価 =====
A.chOk=function(m,p,ch,lot){
 if(!p.unlocked.includes(ch.id))return false;const r=ch.requirements||{};
 if(r.high_transport&&!(hasM(p,'M019')||p.biz.BUS007))return false;
 if(r.quality_required&&lot&&lot.q<.85)return false;
 if(r.trust_required&&A.trust(p)<60)return false;
 if(r.packing_required&&!hasM(p,'M019'))return false;
 if(r.facility_required&&!p.biz.BUS003)return false;
 return true};
A.unitPrice=function(m,p,ch,lot){
 const E=m.env,j=cidx(lot.c),base=T.PRICE[j]/10;
 const dj=m.sat?m.sat[j]:E.dm[j];let f=ch.pricing==='stable'?1+.3*(dj-1):dj;
 let v=base*ch.price_multiplier*f*lot.pm*E.pm*(E.pmCrop[j]||1)*(E.ch[ch.id]||1)*(1+A.chBonus(m,p,ch.id)+A.eff(m,p,'price_bonus',lot.c));
 const direct=ch.id==='SL004'||ch.id==='SL005';
 if(direct){v*=1+T.NEAR.pr*A.regShare(p,3)+(p.biz.BUS001?.2+(A.trust(p)>=70?.05:0):0)+(A.landEff(p,'direct_price_pct')/100)}
 if(ch.id==='SL011'||ch.id==='SL015')v*=1+(p.biz.BUS003?.35:0)+A.synergy(m,p,4);
 if(ch.id==='SL014')v*=E.mac.fx;
 if(lot.c==='C012'&&lot.age>0)v*=1+.05*Math.min(3,lot.age); // 貯蔵米の端境期プレミアム(冷蔵・貯蔵庫が要る)
 if(lot.c==='C012'&&E.riceStd)v*=lot.q>=.9?1.03:.95;
 if(lot.q>=.9&&E.qa)v*=1+E.qa;
 return v};
// 地域の特性: 青葉近郊は消費地に近く、輸送費が安く直売の客足と単価が高い(圃場の比率で効く。全員同じ規則)
A.regShare=(p,r)=>p.fields.length?p.fields.filter(f=>f.region===r).length/p.fields.length:0;
A.landEff=(p,k)=>{let s=0,n=0;for(const f of p.fields){n++;if(f.eff[k])s+=f.eff[k]}return n?s/n:0};
A.transport=function(m,p,ch){if(!REMOTE.has(ch.id))return 0;
 const red=A.eff(m,p,'transport_reduction')+Math.min(0,A.landEff(p,'transport_cost_pct')/100)*-1+A.synergy(m,p,5)+.07*Math.min(3,A.coop(m,p).ship)+T.NEAR.tr*A.regShare(p,3);
 return .4*m.env.mac.log*(.5+.5*m.env.mac.fuel)*Math.max(.3,1-red)*A.fx(p,'ls',1,m)};
const capOf=(m,p,ch)=>{const c=ch.capacity_t_per_turn;if(c==null)return Infinity;let k=m.env.cap[ch.id]||1;
 if(ch.id==='SL004'||ch.id==='SL005')k*=1+A.eff(m,p,'demand_bonus')+A.eff(m,p,'capacity_bonus')+A.eff(m,p,'direct_demand_bonus')+A.landEff(p,'direct_demand_pct')/100+T.NEAR.cap*A.regShare(p,3);return c*k};

A.resolve=function(m){
 if(m.done)return;m.cev=[];for(const q of m.players)q.rep={harv:[]};const E=m.env,Y=m.years*4,s=m.turn%4,P=m.players;m.tal=m.tal||{};
 const alive=P.filter(p=>!p.bankrupt);
 // 1. 未対応の個人イベントは既定の選択肢Aで確定
 for(const p of alive)if(p.offer&&!p.offer.done){const ev=A.PERSONAL[p.offer.id];A.applyChoice(m,p,ev.a.c<0&&p.cash+ev.a.c<0?ev.a:ev.a,p.offer.id);p.offer.done='a'}
 // 2. 農地・設備の申込み解決（同時申込みは入札額→乱数順）
 const reqs=A.shuffle(m,m.reqs);
 const groups={};for(const r of reqs)(groups[r.k+r.card]=groups[r.k+r.card]||[]).push(r);
 for(const key in groups){const g=groups[key].slice().sort((a,b)=>(b.sure?1e9:0)+b.bid-((a.sure?1e9:0)+a.bid));
  let win=null,wpay=0;for(const r of g){const p=P[r.pid];if(p.bankrupt)continue;
   if(r.k==='land'){const c=BY[r.card];if(!m.market.landAvail.includes(c.id))continue;if(p.cash<r.pay||p.fields.length+c.area_ha>A.cap(m,p,'ha'))continue;
    p.cash-=r.pay;p.stats.cost+=r.lease?r.pay:0;if(r.lease)p.annual-=r.pay;
    if(m.mode){const cc=c.tmpl?A.regInst(c.id+'#'+(++m.lxn),c):c;A.addLand(p,Object.assign({},cc,{price:r.pay}),r.lease,m.turn+1);if(c.tmpl){A.logp(p,m.turn,c.name+'を取得(−'+r.pay+'万円)');win=p.id;wpay=r.pay;continue}}else A.addLand(p,c,r.lease,m.turn+1);
    m.market.landAvail=m.market.landAvail.filter(x=>x!==c.id);A.logp(p,m.turn,c.name+(r.lease?'を賃借':'を取得')+'(−'+r.pay+'万円)');win=p.id;wpay=r.pay;break}
   if(r.k==='equip'){const c=BY[r.card];if(m.market.equipAvail[c.id]===0||p.cash<r.bid||hasM(p,c.id))continue;
    p.cash-=r.bid;p.machines.push({id:c.id,cost:c.cost,t0:m.turn,upkeep:c.upkeep,effect:c.effect,value:c.value,crop:c.crop,...(m.mode?{fk:1,v0:c.value}:{})});
    m.market.equipAvail[c.id]=0;A.tally(m,0,r.bid,p);A.logp(p,m.turn,c.name+'を落札(−'+r.bid+'万円)');win=p.id;wpay=r.bid;break}}
  cev(m,{k:g[0].k,c:g[0].card,pids:[...new Set(g.map(r=>r.pid))],w:win,pay:wpay,lease:!!g[0].lease})}
 for(const p of P)p.pend=[];
 // 限定品種の抽選
 const stock={},vr=[],vv={};for(const p of alive)p.fields.forEach(f=>{if(f.crop&&f.crop.vreq&&f.crop.t0===m.turn)vr.push([p,f])});
 for(const [p,f] of A.shuffle(m,vr)){const v=BY[f.crop.vreq];const ve=vv[v.id]=vv[v.id]||{k:'var',c:v.id,pids:[],got:[]};ve.pids.push(p.id);stock[v.id]=stock[v.id]==null?T.CAP[v.rarity]:stock[v.id];
  if(stock[v.id]>0){stock[v.id]--;f.crop.variety=v.id;ve.got.push(p.id);A.logp(p,m.turn,v.name+'を入手')}else{p.cash+=f.crop.vcost;A.logp(p,m.turn,v.name+'は完売（返金）')}f.crop.vreq=null}
 Object.values(vv).forEach(e=>cev(m,e));
 // 3. 株式の同時約定（需給で価格が動く。支配株式は取得プレミアム＋統合費用、保有は発行済の85%まで）
 for(const f of m.stocks){const os=m.orders.filter(o=>o.firm===f.id&&!P[o.pid].bankrupt);if(!os.length)continue;
  const p0f=f.price,net=os.reduce((a,o)=>a+o.q,0),pc0=Math.max(1,Math.round(f.price*(1+clamp(net/100000*m.params.impact,-.3,.3)))) /*大口注文の価格影響は±30%で頭打ち(公開買付に近い扱い)*/,pc=(f.price+pc0)/2;let exec=0;
  let total=P.reduce((a,x)=>a+(x.stocks[f.id]||0),0);
  for(const o of A.shuffle(m,os)){const p=P[o.pid],held=p.stocks[f.id]||0;let q=o.q;
   if(q>0){q=Math.min(q,100000-held,85000-total);if(q<=0)continue;
    const ctrlOther=P.some(x=>x!==p&&(x.stocks[f.id]||0)>50000);if(ctrlOther&&held+q>50000)q=Math.max(0,50000-held);if(q<=0)continue;
    const unit=pc/10000*1.002,over=Math.max(0,held+q-Math.max(50000,held)),cost0=q*unit+over*unit*.05;
    const integ=held<=50000&&held+q>50000?(Math.min(q,held+q-50000)+Math.max(0,50000-held))*pc/10000*.12*0+((held+q)*pc/10000)*T.INTEG:0;
    if(p.cash<cost0+integ){q=Math.floor((p.cash/(unit*1.17))/100)*100;if(q<=0)continue}
    const crossing=held<=50000&&held+q>50000;const ov=Math.max(0,held+q-Math.max(50000,held)),cost=q*unit+ov*unit*.05,ic=crossing?(held+q)*pc/10000*T.INTEG:0;
    if(p.cash<cost+ic){continue}
    p.cash-=cost+ic;p.stocks[f.id]=held+q;total+=q;const b=(p.sb=p.sb||{})[f.id]=(p.sb[f.id]||{q:0,c:0});b.q+=q;b.c+=cost+ic;
    if(crossing){f.owner=p.id;f.pol[p.id]=f.pol[p.id]||'normal';f.since=m.turn;p.stats.takeovers=(p.stats.takeovers||0)+1;A.logp(p,m.turn,f.name+'の経営権を取得（統合費用'+ic.toFixed(0)+'万円）');m.news.unshift({turn:m.turn,text:p.name+'が'+f.name+'の経営権を取得'});cev(m,{k:'ctrl',c:f.id,w:p.id,pids:[p.id]})}}
   else{q=-Math.min(-q,held);if(!q)continue;const pr=-q*pc/10000*.998;p.cash+=pr;p.stocks[f.id]=held+q;total+=q;const b=(p.sb=p.sb||{})[f.id]=(p.sb[f.id]||{q:0,c:0});const part=b.q?b.c*(-q/b.q):0;b.c-=part;b.q+=q;const gain=pr-part;p.stats.stockReal=(p.stats.stockReal||0)+gain;p.annual+=gain}
   exec+=q;if((p.stocks[f.id]||0)<=50000&&f.owner===p.id){delete f.owner;delete f.pol[p.id]}}
  f.price=Math.max(1,Math.round(f.price*(1+clamp(exec/100000*m.params.impact,-.3,.3))));cev(m,{k:'stk',c:f.id,pids:[...new Set(os.map(o=>o.pid))],d:{pct:f.price/p0f-1,exec}})}
 // 4. 成長と収穫
 const lots={},hv={};
 for(const p of alive){const need=A.laborNeed(m,p),have=A.laborHave(m,p),ratio=need>0?Math.min(1,have/need):1;p.ratio=ratio;const mg=A.mgmt(m,p),rb=p.staff.filter(x=>x.id==='L010').reduce((q,x)=>q+.02+Math.min(.04,.01*(m.turn-x.t0)/4),0);
  p.fields.forEach(f=>{const cr=f.crop;if(!cr)return;const c=BY[cr.id],j=cidx(c.id),dur=c.turns,md=A.mods(f);
   let w=E.w;const hc=f.house&&m.mode?A.houseCond(m,f):1,prot=f.house?T.HOUSE[f.house].prot*(s===3&&!hasM(p,'M020')?.5:1)*hc:0;if(w<0)w*=1-prot;
   const reg=T.REGW[f.region],sens=s===1?T.HEAT[j]:(s===0||s===3)?T.COLD[j]:1,red=s===1?md.heat:(s===0||s===3)?md.cold:0;
   const dd=A.dm(m,'disaster'),wd=w<0?w*dd:w;const base=1+wd+reg+Math.max(0,-wd)*(1-sens+red*sens);cr.q*=Math.pow(clamp(base,.55,1.25),1/dur);
   const lk=s===1?'heat_damage_pct':(s===0||s===3)?'cold_damage_pct':null;
   if(lk)cr.q*=1+Math.max(0,-wd)*(-(f.eff[lk]||0)/100*sens)/dur;
   if(s===1&&w<-.10)cr.q*=1-.22*dd*(1-(hasM(p,'M015')?.7:0))*(1-md.drought)*(1+(f.eff.drought_damage_pct||0)/100);
   if(s<=2&&w>.13)cr.q*=1-.20*dd*(1-(hasM(p,'M016')?.6:0))*(1-md.flood)*(1+(f.eff.flood_damage_pct||0)/100);
   let net=0;if(E.pest)net+=T.PD[j]*(1-md.pest);if(E.disease)net+=T.DD[j]*(1-md.dis);cr.q*=Math.pow(1-net*dd,1/dur);
   if(Math.abs(E.w)>.10&&T.PHYS[j])cr.q*=Math.pow(1-T.PHYS[j]*(1-md.physio)*dd,1/dur);
   if(s===1&&f.eff.summer_yield_pct)cr.ey=(cr.ey||0)+f.eff.summer_yield_pct/100/dur;
   cr.q*=Math.pow(ratio,1/dur);
   if(s===3&&E.w<-.12&&f.house){const d=(f.region===1?100:30)*(/M01[234]/.test(f.house)&&f.house!=='M011'?.3:1)*dd;p.cash-=d;p.annual-=d;A.tally(m,6,0,p)}
   if(s===3&&E.snow&&f.house){p.cash-=E.snow*dd;p.annual-=E.snow*dd}
   if(s===3&&f.house){const hc=T.HEATC[f.house]*E.mac.fuel*(hasM(p,'M020')?.8:1)*(1-A.synergy(m,p,6)*.5);p.cash-=hc;p.annual-=hc;p.stats.heat=(p.stats.heat||0)+hc}
   if(f.house)A.tally(m,6,8,p);
   if(--cr.left>0)return;
   const hy0=f.house?T.HOUSE[f.house].y:1,hy=f.house?(hc===1?hy0:1+(hy0-1)*hc)*(1+(f.eff.greenhouse_yield_pct||0)/100):1,ry=c.id==='C012'?(f.eff.rice_yield_pct||0)/100:0;
   const wf=(c.id==='C020'&&cr.t0%4===3)?.6:1; // 冬の牧草(麦類・緑肥)は生育が遅く収量が小さい
   const ym=wf*(1+md.y+rb+f.fert*.02+cr.yb-(cr.rot||0)+(cr.ey||0)+ry+(f.eff.yield_pct||0)/100)*hy*mg.eff*(1+A.groupSyn(m,p))*A.dm(m,'yield');
   const t=c.revenue*ym*cr.q*10/T.PRICE[j];
   let pm=1+md.pr+(c.id==='C012'&&hasM(p,'M025')?.1:0);
   (lots[p.id]=lots[p.id]||[]).push({c:c.id,t,q:cr.q,pm,age:0,wr:md.waste,...(m.mode?{o:p.id}:{})});p.rep.harv.push({c:c.id,t,q:cr.q,j,ratio,md:md.y,rot:cr.rot||0,hy,mg:mg.eff,house:!!f.house,ym,rev:c.revenue*ym*cr.q,pest:!!E.pest,dis:!!E.disease,fert:f.fert*.02,vr:cr.variety||null,items:(cr.items||[]).slice()});(hv[j]=hv[j]||new Set()).add(p.id);m.supNow[j]+=c.revenue*ym*cr.q;{const k=f.house?'hHarv':'oHarv';p.stats[k]=(p.stats[k]||0)+c.revenue*ym*cr.q;if(f.house){p.stats.hCost=(p.stats.hCost||0)+c.cost}else p.stats.oCost=(p.stats.oCost||0)+c.cost}
   p.stats.harv=(p.stats.harv||0)+t;if(c.id==='C012'&&!hasM(p,'M023')){const df=c.revenue*ym*cr.q*.035;p.cash-=df;p.annual-=df;p.stats.drying=(p.stats.drying||0)+df}if(c.id==='C012'){const pay=A.riceSub(m,p);p.cash+=pay;p.annual+=pay;p.stats.subsidy=(p.stats.subsidy||0)+pay}if(mg.travel>0){const tc=t*T.PRICE[j]/10*mg.travel;p.cash-=tc;p.annual-=tc;p.stats.cost+=tc}if(E.subRice&&c.id==='C012'){p.cash+=E.subRice;p.annual+=E.subRice}
   A.tally(m,6,t*.3,p);f.crop=null})}
 m.sat=E.dm.map((d,j)=>clamp(d-T.SAT*m.supNow[j]/T.MKT(j),.45,1.5));
 for(const j in hv)cev(m,{k:'mkt',c:A.CROPS[j].id,pids:[...hv[j]],d:{dm:E.dm[j],sat:m.sat[j],sup:m.supNow[j]}});
 // 5. 販売
 const wantMap={};
 for(const p of alive){const L=(lots[p.id]||[]);p.inv.forEach(l=>L.push(l));p.inv=[];lots[p.id]=L}
 if(A.dealSettle)A.dealSettle(m,lots,alive);
 for(const p of alive){const L=lots[p.id];
  if(p.late){p.cash+=p.late;p.annual+=p.late;p.late=0}
  // 契約履行
  for(const c of p.contracts.filter(x=>x.k==='sale'&&x.due===m.turn)){const ch=BY[c.ch];let need=c.q,del=0,ow=0;
   for(const l of L.filter(x=>x.c===c.crop)){if(need<=0)break;if(ch.requirements&&ch.requirements.quality_required&&l.q<.85)continue;const t=Math.min(need,l.t);l.t-=t;need-=t;del+=t;if(l.o===p.id)ow+=t}
   const gross=del*c.price,fee=gross*(ch.fee_pct||0)/100,tr=del*A.transport(m,p,ch),pen=need*c.price*.2,net=gross-fee-tr-pen;
   p.cash+=net;p.annual+=net;p.stats.rev+=gross;if(p.tl&&del>0)p.tl.agri+=gross*ow/del;A.tally(m,5,del,p);A.tally(m,4,del*.5,p);A.logp(p,m.turn,ch.name+'契約 '+del.toFixed(1)+'t納品'+(need>1e-6?'（不足'+need.toFixed(1)+'t 違約金'+pen.toFixed(0)+'万円）':'')+' 純額'+net.toFixed(0)+'万円')}
  p.contracts=p.contracts.filter(x=>!(x.k==='sale'&&x.due<=m.turn))}
 let sold={};
 for(let round=0;round<4;round++){const req={};
  for(const p of alive){const ch=BY[p.sell[round]];if(!ch)continue;
   for(const l of lots[p.id]){if(l.t<=1e-9||l.done)continue;if(!A.chOk(m,p,ch,l))continue;(req[ch.id]=req[ch.id]||[]).push([p,l,l.t])}}
  for(const chId in req){const ch=BY[chId],rs=req[chId];const tot={};rs.forEach(([p,l,t])=>tot[p.id]=(tot[p.id]||0)+t);
   // 共有枠: 全員の希望数量を合算し、超過時は比例配分
   let sum=0,capSum=Infinity;const caps={};for(const p of alive)caps[p.id]=capOf(m,p,ch);
   sum=Object.values(tot).reduce((a,b)=>a+b,0);const maxCap=Math.max(...Object.values(caps));capSum=maxCap;const k=sum>capSum?capSum/sum:1;if(k<1)cev(m,{k:'cap',c:ch.id,pids:Object.keys(tot).map(Number),d:{k}});
   for(const [p,l,t] of rs){const q=t*k;if(q<=0)continue;l.t-=q;const price=A.unitPrice(m,p,ch,l),gross=q*price,fee=gross*(ch.fee_pct||0)/100,tr=q*A.transport(m,p,ch),net=gross-fee-tr;
    let cut=net;if(p.delay&&round===0){const d=net*p.delay;p.late=(p.late||0)+d;cut-=d}
    p.cash+=cut;p.annual+=net;p.stats.rev+=gross;p.stats.sold+=q;(p.stats.ch=p.stats.ch||{})[ch.id]=(p.stats.ch[ch.id]||0)+gross;sold[p.id]=(sold[p.id]||0)+net;if(p.tl&&l.o===p.id)p.tl.agri+=gross;
    A.tally(m,4,ch.id==='SL011'||ch.id==='SL015'?q*1.5:q*.5,p);if(REMOTE.has(ch.id))A.tally(m,5,q,p);
    if(ch.id==='SL004'||ch.id==='SL005')p.directRev=(p.directRev||0)+gross}}}
 p0:for(const p of alive){p.delay=0;let used=0;const cap=p.storOut>m.turn?0:storageCap(p);
  for(const l of lots[p.id]){if(l.t<=1e-9)continue;const lim=T.LIMIT[l.c];
   if(lim&&cap&&l.age<lim&&used+l.t<=cap){used+=l.t;const loss=Math.max(0,.05*(1-l.wr-(hasM(p,'M017')?.1:0)-(hasM(p,'M018')?.2:0)-(l.c==='C012'&&hasM(p,'M023')?.2:0))*m.env.waste);l.t*=1-loss;l.age++;p.inv.push(l);continue}
   const ch=BY.SL001,q=l.t,price=A.unitPrice(m,p,ch,l),gross=q*price,fee=gross*.08,net=gross-fee;if(p.tl&&l.o===p.id)p.tl.agri+=gross;p.cash+=net;p.annual+=net;p.stats.rev+=gross;(p.stats.ch=p.stats.ch||{}).SL001=(p.stats.ch.SL001||0)+gross;A.tally(m,4,q*.5,p);l.t=0}}
 // 6. 事業・人件費・利息・賃借
 const owners={};for(const p of alive)for(const k in p.biz)owners[k]=(owners[k]||0)+1;
 const dAll=clamp(1+.5*(E.dm.reduce((a,b)=>a+b,0)/20-1)+A.norm(m,0,.06),.6,1.3);m.bizDemand=dAll;
 for(const p of alive){
  for(const k in p.biz){const c=BY[k];let d=clamp(dAll*(1+A.eff(m,p,'demand_bonus')*.5)/(1+m.params.bizSplit*(owners[k]-1)),.4,1.5),fixed=c.annual_fixed_cost*(1-A.eff(m,p,'operating_cost_reduction'));
   const bsf=(k==='BUS007'||k==='BUS008')?1:clamp(m.params.bizBase+(1-m.params.bizBase)*p.fields.length/m.params.bizRef,m.params.bizBase,1.2); // 事業は自社の生産規模(農地ha)に応じた集客・原料量で決まる(全員同じ規則)
   d=d*bsf;
   let prof=c.annual_base_net_profit?((c.annual_base_net_profit+c.annual_fixed_cost)*d-fixed)/4:-fixed/4;
   if(k==='BUS004'||k==='BUS002'){ // 観光農園・カフェ: 季節・作付けの多様さ・地域の評判・相互の集客で変わる(全員同じ規則)
    const sea=[1.15,1.3,1.0,.55][s],div=new Set(p.fields.filter(f=>f.crop).map(f=>f.crop.id)).size,rep=1+(A.trust(p)-50)/250;
    const partner=(k==='BUS004'&&p.biz.BUS002)||(k==='BUS002'&&p.biz.BUS004)?1.1:1;
    const dv=k==='BUS004'?1+.03*Math.min(6,div)-.1:1;
    prof=((c.annual_base_net_profit+c.annual_fixed_cost)*d*sea*dv*rep*partner*(1+(k==='BUS004'?A.eff(m,p,'direct_demand_bonus'):0))-fixed)/4;
    p.stats.tour=(p.stats.tour||0)+prof}
   if(k==='BUS004')prof*=1+A.landEff(p,'tourism_profit_pct')/100;prof=Math.round(prof*10)/10;p.cash+=prof;p.annual+=prof;p.stats.biz=(p.stats.biz||0)+prof;if(p.tl)p.tl.biz+=Math.max(0,prof+fixed/4)}
  const wage=p.staff.reduce((a,x)=>a+BY[x.id].cost/4,0)*(p.staffRaise||1)*E.mac.wage*(1-A.synergy(m,p,1))*(1-A.eff(m,p,'operating_cost_reduction'))*A.dm(m,'wage');
  p.cash-=wage;p.annual-=wage;p.stats.cost+=wage;A.tally(m,1,wage,p);
  let intr=0;for(const l of p.loans){const r=Math.max(.002,l.rate+(p.crisis?.015:0)+E.mac.rate-A.eff(m,p,'interest_reduction')-(p.rateUp&&p.rateUp.until>m.turn?-p.rateUp.v:0)-A.synergy(m,p,7)*l.rate)*A.dm(m,'rate');intr+=l.bal*r/4}
  p.cash-=intr;p.annual-=intr;p.stats.cost+=intr;
  for(const f of p.fields)if(f.lease&&f.lease===m.turn+1&&s===3){} // 更新は年初
  A.tally(m,7,A.debt(p)*.05,p)}
 // 7. 地域・出来事の後処理
 for(const p of alive){
  for(const c of p.contracts.filter(x=>x.k==='work'&&x.due===m.turn)){const n=p.nb[c.nb],busy=(s===0||s===2),wi=A.workInfo(p);
   const short=A.laborNeed(m,p)>A.laborHave(m,p)*1.02;
   const fee=wi.ha*(busy?wi.rateBusy:wi.rateOff)*wi.mf*(short?.6:1);p.cash+=fee;p.annual+=fee;p.stats.work=(p.stats.work||0)+fee;if(p.tl)p.tl.biz+=fee;
   if(short&&n){n.trust=clamp(n.trust-3,0,100);A.logp(p,m.turn,'作業受託で人手が足りず、先方に迷惑をかけた')}
   else A.logp(p,m.turn,'作業受託の報酬 +'+fee.toFixed(0)+'万円');}
  p.contracts=p.contracts.filter(x=>!(x.k==='work'&&x.due<=m.turn));
  if(p.plantTurn===m.turn&&A.coop(m,p).buy){const rb=p.plantSpend*.03*Math.min(3,A.coop(m,p).buy);p.cash+=rb;p.annual+=rb;p.stats.coopSave=(p.stats.coopSave||0)+rb}
  p.nb.forEach(n=>{if(n.last!==m.turn){n.close=clamp(n.close-2,0,100);n.trust=clamp(n.trust-1,0,100)}n.sus=clamp(n.sus-1,0,100);n.jeal=clamp(n.jeal+(p.fields.length>=8?2:-1),0,100);n.econ=clamp(n.econ+(p.fields.length>=5?1:0),0,100)});
  if(E.absentTr&&p.oppDone!==m.turn)p.nb.forEach(n=>n.trust=clamp(n.trust+E.absentTr,0,100));
  p.nb.forEach(n=>{n.trust=clamp(n.trust+.25,0,100)}); // 平時の緩やかな信頼回復(Python: 毎季+1相当を分散)
 }
 if(E.award){const top=A.ranking(m)[0];if(top){const p=P[top.id];p.nb.forEach(n=>n.trust=clamp(n.trust+10,0,100));A.addFx(p,'chb',.03,m.turn+4);p.fxs[p.fxs.length-1].chs=['all'];A.logp(p,m.turn,'農業表彰を受賞')}}
 // 8. 株価更新: 業績(農業資材・販売の実績)・ニュース・需給・企業成長・経営方針
 m.stocks.forEach((f,i)=>{const tal=m.tal[i]||0;f.tal=Math.round(tal);(f.talh=f.talh||[]).push(f.tal);if(f.talh.length>12)f.talh.shift();f.ema=f.ema==null?Math.max(tal,10):f.ema;const actF=clamp(1+.3*(tal/T.TALREF[i]-1),.85,1.2); // 全プレイヤーの購入(自分も含む)の合計が、標準的な水準よりどれだけ多いかで業績が動くf.ema=.7*f.ema+.3*tal;f.act=actF;
  f.earn=clamp(.75*(f.earn||1)+.25*actF*(f.owner!=null&&(f.pol[f.owner]==='margin')?1.04:1),.6,1.5);if(f.owner!=null&&f.pol[f.owner]==='research'&&m.turn-(f.since||0)>=2)f.earn=clamp(f.earn+.006,.6,1.5); // 研究開発方針は2季後から着実に業績を伸ばす
  f.eyear=(f.eyear||[]);f.eyear.push(f.earn);
  { // 四半期(季)の損益: 売上・営業利益・純利益。乱数は使わず、業績指数と経営方針から決まる
   const po=f.owner!=null?f.pol[f.owner]:null,rev=f.base*10*.9*f.earn/4,mg=clamp(.10+.35*(f.earn-1)+(po==='margin'?.03:po==='research'?-.02:0),-.03,.28),op=rev*mg,net=op*.72;
   (f.fin=f.fin||[]).push({turn:m.turn,rev:Math.round(rev),op:Math.round(op),net:Math.round(net)});if(f.fin.length>24)f.fin.shift()}
  const pol=f.owner!=null?f.pol[f.owner]:null,g=(pol==='research'?.045:pol==='margin'?.01:.015)/4;f.base=f.base*(1+g);
  const target=f.base*Math.pow(f.earn,.6)*f.mult;
  f.price=Math.max(1,Math.round(f.price*Math.exp(A.norm(m,0,T.STOCKVOL))*(1+m.params.stockPull*(target/f.price-1))));
  f.mult=1+(f.mult-1)*.6;f.hist.push(f.price)});
 // 9. 年度末
 if(s===3){A.yearEnd(m);A.introduce(m)}
 // 10. 倒産判定・次季
 for(const p of alive){if(p.cash<0)A.liquidate(m,p);if(p.bankrupt)continue;const n=A.net(m,p),d=A.debt(p);const was=p.crisis;p.crisis=(p.cash<T.BUFFER&&d>0)||(d>0&&d>n*.9);
  if(p.crisis&&!was){p.stats.crises=(p.stats.crises||0)+1;p.crisisT=m.turn;A.logp(p,m.turn,'経営危機: 借入過多・資金不足（金利上昇・採用難・行動力低下）')}
  if(!p.crisis&&was){p.stats.recovered=(p.stats.recovered||0)+1;A.logp(p,m.turn,'経営危機を脱した')}
  if(p.crisis&&A.trust(p)>=70&&!(p.aid>m.turn)&&!p.aidUsed){p.aid=m.turn+5;p.aidUsed=true;A.logp(p,m.turn,'地域の再建支援: 季節雇用の賃金が軽減')}
  p.stats.peak=Math.max(p.stats.peak,n)}
 const lfin=m.mode?A.longEnd(m):false;
 m.supPrev=m.supNow;m.supNow=Array(20).fill(0);m.sat=null;m.turn++;m.reqs=[];m.tal={};m.lab={prev:m.lab.hired,hired:0,used:{}};
 if(A.dealReturn)A.dealReturn(m);
 for(const p of P){p.ready=false;p.ap=Math.max(1,5+(p.apNext||0)-(p.crisis?1:0));p.apNext=0;p.used=[];p.seasonal=[];p.tmp=p.tmp.filter(x=>x.until>m.turn);p.actives=p.actives.filter(a=>a.until>m.turn);p.fxs=(p.fxs||[]).filter(e=>e.until>m.turn);
  if(p.cpremNext){p.cprem=p.cpremNext;p.cpremNext=0}
  // 年初の賃借更新
  if(m.turn%4===0&&m.turn<Y)for(const id of [...new Set(p.fields.filter(f=>f.lease&&f.lease<=m.turn).map(f=>f.landId))]){const c=BY[id];const fs=p.fields.filter(f=>f.landId===id);
   if(fs[0].lessor!=null){if(A.dealLandBack)A.dealLandBack(m,p,id);continue}
   const rent=fs[0].rent!=null?fs[0].rent:(c&&c.annual_rent)||0;if((c||fs[0].rent!=null)&&p.cash>=rent+A.T.BUFFER&&!fs.some(f=>f.crop)){p.cash-=rent;p.annual-=rent;fs.forEach(f=>f.lease=m.turn+4)}else{p.fields=p.fields.filter(f=>f.landId!==id);if(c&&c.acquisition!=='initial')m.market.landAvail.push(id)}}}
 if(m.turn>=Y||lfin){if(m.mode==='challenge'&&!m.chRes)A.chResult(m);m.done=true;m.phase='done';m.result=A.ranking(m);return}
 A.drawEnv(m)};
A.introduce=function(m){for(const p of m.players){p.introLand=null;if(p.bankrupt||A.trust(p)<60)continue;
  let best=null;for(const l of A.LANDS){if(l.acquisition!=='normal'||!m.market.landAvail.includes(l.id))continue;const e=l.effects||{};
   const sc=((e.yield_pct||0)+(e.rice_yield_pct||0)*.6+(e.greenhouse_yield_pct||0)*.4-(e.labor_pct||0)*.5-(e.flood_damage_pct||0)*.2)/Math.max(1,l.price/l.area_ha);
   if(!best||sc>best.s)best={id:l.id,s:sc}}if(best&&best.s>0)p.introLand=best.id}};
A.yearEnd=function(m){
 const E=m.env,Y=m.years*4;
 // 支配下企業の年次リスク(経営方針で異なる)と決算ニュース
 for(const f of m.stocks){const avg=f.eyear&&f.eyear.length?f.eyear.reduce((a,b)=>a+b,0)/f.eyear.length:1;f.earnAvg=avg;f.eyear=[];
  const dv0=f.divm||1;if(avg>1.05)f.divm=Math.min(1.6,dv0+.1);else if(avg<.95)f.divm=Math.max(.5,dv0-.1);else f.divm=dv0+(1-dv0)*.3; // 配当方針: 増益で増配、減益で減配
  { const q=(f.fin||[]).slice(-4),sum=k=>q.reduce((x,y)=>x+y[k],0),prev=(f.res||[]).slice(-1)[0],fc=f.fcast==null?1:f.fcast,sur=avg-fc,g=(a,b)=>b?+((a/b-1)*100).toFixed(1):0;
   const dps=Math.round(f.base*f.div*f.divm*clamp(avg,.5,1.6));
   (f.res=f.res||[]).push({turn:m.turn,year:Math.floor(m.turn/4)+1,earn:+avg.toFixed(2),rev:sum('rev'),op:sum('op'),net:sum('net'),dps,dtot:Math.round(dps*10),price:f.price,
    gRev:prev?g(sum('rev'),prev.rev):0,gOp:prev?g(sum('op'),prev.op):0,gNet:prev?g(sum('net'),prev.net):0,fc:+fc.toFixed(2),sur:+sur.toFixed(3),owner:f.owner,pol:f.owner!=null?f.pol[f.owner]:null});if(f.res.length>8)f.res.shift();
   f.mult*=1+clamp(sur,-.07,.07);f.fcast=f.earn;f.surNews=sur>.03?'予想を上回る':sur<-.03?'予想を下回る':'予想並み'}
  m.news.unshift({turn:m.turn,text:f.name+'の通期決算: '+(avg>1.05?'増益':avg<.95?'減益':'横ばい')+(f.divm>dv0+.01?'・増配':f.divm<dv0-.01?'・減配':'')+'('+f.surNews+')',firm:f.id});
  if(f.owner!=null){const pol=f.pol[f.owner],pr=pol==='margin'?.12:pol==='research'?.05:.04;
   if(A.rnd(m)<pr){const t=pol==='research'?'研究開発が不調':'不祥事・離職が発生';f.mult*=pol==='research'?.85:.78;f.divm=.5;f.price=Math.round(f.price*(pol==='research'?.93:.88));m.news.unshift({turn:m.turn,text:f.name+'で'+t});A.logp(m.players[f.owner],m.turn,f.name+'で'+t+'（経営リスク）')}}}
 m.news=m.news.slice(0,40);
 for(const p of m.players){if(p.bankrupt)continue;
  let up=0;for(const x of p.machines)up+=x.upkeep;for(const f of p.fields)if(f.house){up+=BY[f.house].upkeep;p.stats.hUp=(p.stats.hUp||0)+BY[f.house].upkeep}
  up*=(p.upkMult||1)*(1-A.eff(m,p,'operating_cost_reduction'))*(1-A.synergy(m,p,6)*.5);p.cash-=up;p.annual-=up;
  let dep=0;for(const x of p.machines)dep+=x.cost/T.LIFE;for(const f of p.fields)if(f.house)dep+=BY[f.house].cost/T.HLIFE;p.annual-=dep*.5;
  // 配当: 業績(通期の業績指数)に連動。支配株は維持費もかかる
  let div=0,ctrl=0;for(const f of m.stocks){const h=p.stocks[f.id]||0;if(!h)continue;const pol=f.pol[p.id],pmul=pol==='research'?.6:pol==='margin'?1.4:1;div+=A.divPerYear(m,f,h,pol);if(h>50000)ctrl+=A.upkeepBase(f)*(pol==='research'?.65:pol==='margin'?1.35:1)}
  p.cash+=div-ctrl;p.annual+=div-ctrl;p.dividends+=div;p.stats.ctrl=(p.stats.ctrl||0)+ctrl;
  const tax=Math.max(0,p.annual)*T.TAX;p.cash-=tax;
  const due=p.loans.filter(l=>l.due<=m.turn+1);for(const l of due){const pay=Math.min(l.bal,Math.max(0,p.cash));p.cash-=pay;l.bal-=pay}
  p.loans=p.loans.filter(l=>l.bal>1e-8);
  if(!p.noAuto){for(const l of p.loans.sort((a,b)=>b.rate-a.rate)){const pay=Math.min(l.bal,Math.max(0,p.cash-T.BUFFER));p.cash-=pay;l.bal-=pay}p.loans=p.loans.filter(l=>l.bal>1e-8)}
  if(p.led)p.led.closed+=p.annual-tax;const net=A.net(m,p);p.acct.push({year:(m.turn+1)/4,profit:p.annual,tax,div,net,ctrl});p.annual=0;p.opening=net;
  A.logp(p,m.turn,'決算: 純資産'+net.toFixed(0)+'万円 税'+tax.toFixed(0)+'万円')}
 m.stocks.forEach(f=>{f.divm=1})};
A.liquidate=function(m,p){
 for(const f of m.stocks){if(p.cash>=0)break;const h=p.stocks[f.id]||0;if(h){p.cash+=h*f.price/10000*.999;p.stocks[f.id]=0;delete f.pol[p.id]}}
 for(const k of Object.keys(p.biz)){if(p.cash>=0)break;p.cash+=BY[k].cost*.6;delete p.biz[k]}
 while(p.cash<0&&p.machines.length){const x=p.machines.pop();p.cash+=x.cost*Math.max(0,1-(m.turn-x.t0)/(4*T.LIFE))*.5}
 for(const id of [...new Set(p.fields.filter(f=>f.owned).map(f=>f.landId))].reverse()){if(p.cash>=0)break;const fs=p.fields.filter(f=>f.landId===id);if(fs.some(f=>f.crop)||p.fields.length-fs.length<1)continue;const c=BY[id];if(!c)continue;p.cash+=m.mode?fs.reduce((a,f)=>a+f.price,0)*.7:c.price*.7;p.fields=p.fields.filter(f=>f.landId!==id)}
 if(p.cash<0){p.loans.push({id:'arrears',bal:-p.cash,rate:0,due:99});p.cash=0;p.bankrupt=true;p.fields.forEach(f=>f.crop=null);A.logp(p,m.turn,'経営破綻')}};
// 全員の行動が確定したら解決（BOTは自動確定）
A.stepIfReady=function(m){if(m.done)return false;if(m.players.every(p=>p.ready||p.bankrupt)){A.resolve(m);return true}return false};
})();
