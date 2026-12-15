(function(){const A=globalThis.AGRI=globalThis.AGRI||{};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));A.clamp=clamp;
const C=A.CARDS,BY={};C.forEach(c=>BY[c.id]=c);A.BY=BY;
const by=k=>C.filter(c=>c.category===k);
const CROPS=by('crop');A.CROPS=CROPS;const cidx=id=>parseInt(id.slice(1))-1;A.cidx=cidx;
// ---- Pythonエンジン(agri_balance_v27f6)から移植した定数 ----
const T=A.T={
 HEAT:[1.8,1.6,1.4,1.5,1.7,1.2,1.3,.8,1.1,.6,.6,1.2,.8,.6,.7,.6,1.5,.7,.8,.7],
 COLD:[.8,.8,.6,.5,.4,.6,.9,.5,.6,1.5,1.5,1.4,1.5,1.7,1.7,1.7,.8,.6,.5,.5],
 PD:[.22,.22,.30,.30,.18,.22,.18,.15,.20,.25,.25,.12,.22,.25,.28,.28,.20,.15,.12,.08],
 DD:[.28,.25,.25,.28,.20,.18,.30,.25,.22,.15,.20,.20,.32,.28,.32,.28,.35,.25,.22,.08],
 PRICE:[150,140,80,60,200,50,160,110,100,250,500,700,200,250,200,250,600,850,650,40],
 PPEST:[.12,.35,.20,.03],PDIS:[.15,.30,.25,.05],REGW:[0,.018,.018,.018],
 WSD:.12,DSD:.10,DMU:-.005,TAX:.2,BUFFER:650,STOCKVOL:.055,DIVRATE:.04,
 CAP:{R:4,SR:2,SSR:1},LIMIT:{'C003':1,'C009':1,'C007':2,'C008':2,'C019':3,'C012':4},
 HOUSE:{M011:{prot:.5,y:1.15},M012:{prot:.6,y:1.12},M013:{prot:.7,y:1.32},M014:{prot:.9,y:1.40}},
 LIFE:8,HLIFE:12
};
T.STAFFCAP={L002:1,L003:1.5,L004:1.5,L005:2,L006:8,L007:1,L008:1,L009:1.5,L010:1};
T.SEASON_WAGE=[.95,1.10,1.15,.85];T.LAB_SUPPLY=32;T.LAB_STOCK={L011:999,L012:999,L013:8,L014:5,L015:3};
T.MKT=j=>j===11?18540:4000;T.HEATC={M011:12,M012:9,M013:6,M014:4};T.SAT=.22;
// 業種別の買収メリットの強さ(0:重工=設備費 1:人材=人件費・雇用費 2:種苗=種苗費 3:化学=資材費 4:食品=加工品の価格 5:物流=輸送費 6:エネルギー=暖房費 7:銀行=金利)
T.SYN=[.15,.24,.20,.18,.15,.24,.15,.12];
T.SYN_TXT=['設備の購入費が下がる','常勤・季節雇用の費用が下がる','種苗・品種の費用が下がる','資材(肥料・農薬)の費用が下がる','加工品の価格が上がる','輸送費が下がる','ハウスの暖房費が下がる','借入金利が下がる'];
T.TALREF=[307,306,485,347,151,246,150,220]; // 4人が通常の経営をしたときの、業種別の1季当たり需要(万円相当)
T.NEAR={tr:.25,cap:.5,pr:.06}; // 青葉近郊の「消費地に近い」利点
T.INTEG=.08;T.GSYN=.20; // グループ会社との連携で農場の収量・販売が伸びる割合(業種との相性FITを掛ける) // 買収時の統合費用(取得額に対する割合)
// 生理障害(裂果・チップバーン・裂根等)の感受性。極端な天候(|w|>.10)で全員に同じ規則で発生
T.PHYS={0:.06,2:.05,3:.05,5:.05,6:.04,8:.05,12:.08,13:.05,16:.06};
T.FAC_CROPS=new Set(['C013','C014','C015','C016','C017']); // Python準拠: 施設がないと作付けできない作物
A.REGIONS=['豊穣平野','白峰高原','陽光台地','青葉近郊'];
// 難易度補正: NORMALは補正なし(係数1)。EASYは全席(人間もBOTも)に同じ補正
A.DIFFS={normal:{name:'NORMAL',desc:'標準の経済バランス'},easy:{name:'EASY',desc:'資材費・人件費・機械施設費・借入金利が安く、収量が増え、災害被害が半分'}};
A.EASY={input:.8,wage:.8,equip:.9,yield:1.1,disaster:.5,rate:.7};
A.dm=(m,k)=>m&&m.diff==='easy'?A.EASY[k]:1;
// 上場企業の規模: 農家の資金規模で経営権(50.1%)に手が届くよう、時価総額を約4,000〜12,000万円に設定
A.FIRMS=[['3831','サバとら重工',1250,.02],['3838','サバミー',600,.015],['2101','豊穣種苗',425,.025],['2102','北辰化学',750,.03],['2103','大地食品',900,.025],['2104','青葉物流',490,.025],['2105','旭光エネルギー',1050,.035],['2106','みらい農業銀行',800,.03]];
A.LOANS=[['equipment','設備資金',3000,.015,3],['operating','運転資金',1000,.03,1],['expansion','規模拡大',5000,.04,3],['emergency','緊急資金',500,.12,1]];
A.LADDER=['SL007','SL010','SL003','SL013','SL008','SL014','SL009','SL015'];
A.BASE_CH=['SL001','SL002','SL004','SL005','SL006','SL011','SL012'];
A.NB=[['高原のベテラン農家','veteran'],['若手農業法人','young'],['地域の有力農家','leader']];

const ok=(msg)=>({ok:true,msg:msg||''}),ng=(msg)=>({ok:false,msg});
A.ok=ok;A.ng=ng;
const LAND_INIT=by('land').filter(l=>l.acquisition==='initial');
A.LANDS=by('land');

// ===== 試合の生成 =====
A.newMatch=function(o){
 const m={v:29,seed:o.seed>>>0,rs:o.seed|0,years:o.mode?(o.years||A.CAPYEARS):(o.years||3),turn:0,phase:'plan',done:false,players:[],
  env:null,news:[],lot:{},market:{landAvail:A.LANDS.filter(l=>l.acquisition!=='initial').map(l=>l.id),equipAvail:{}},
  stocks:A.FIRMS.map(([id,name,price,div],i)=>({id,name,price,base:price,div,sector:i,mult:1,act:1,hist:[price],pol:{}})),
  mode:o.mode||null,div:o.div||null,...(o.diff==='easy'?{diff:'easy'}:{}),orders:[],reqs:[],tal:{},cu:{},supNow:Array(20).fill(0),supPrev:Array(20).fill(0),sat:null,lab:{prev:0,hired:0,used:{}},cprem:0,fxv:1,log:[],costNext:null,params:Object.assign({stockPull:.25,impact:1.5,bizSplit:.3,bizBase:.6,bizRef:8},o.params||{})};
 const regs=A.shuffle(m,[0,1,2,3]);
 (o.players||[]).forEach((pl,i)=>m.players.push(A.newPlayer(m,i,pl,regs[i])));
 if(m.mode&&A.longInit)A.longInit(m);
 A.drawEnv(m);return m};
A.newPlayer=function(m,id,pl,region){
 const p={id,name:pl.name,type:pl.type||'bot',style:pl.style||0,region,cash:5000,loans:[],fields:[],machines:[],staff:[],seasonal:[],
  ap:5,used:[],actives:[],biz:{},stocks:{},nb:A.NB.map(([n,t])=>({name:n,type:t,trust:50,close:20,econ:50,sus:0,jeal:0,gifts:0,last:-1,mem:[]})),
  inv:[],sell:['SL004','SL001'],contracts:[],unlocked:A.BASE_CH.slice(),tmp:[],annual:0,opening:5600,acct:[],dividends:0,
  brs:(m.seed*31+id*7919)|0,pend:[],ready:false,bankrupt:false,log:[],stats:{rev:0,cost:0,sold:0,peak:5600},offer:null,delay:0,quit:0,riskMach:0,boughtVar:0};
 const li=LAND_INIT[region];A.addLand(p,li,false,m.turn);
 return p};
A.addLand=function(p,card,lease,turn,mods){
 for(let i=0;i<card.area_ha;i++){const f={region:A.REGIONS.indexOf(card.region),landId:card.id,eff:Object.assign({},card.effects),owned:!lease,lease:lease?turn+4:null,crop:null,fert:0,house:null,price:card.price/card.area_ha,hage:0};
  if(mods){if(mods.labor)f.eff.labor_pct=(f.eff.labor_pct||0)+mods.labor;if(mods.yield)f.eff.yield_pct=(f.eff.yield_pct||0)+mods.yield}
  p.fields.push(f)}};
A.trust=p=>p.nb.reduce((a,n)=>a+n.trust,0)/p.nb.length;

// ===== 圃場の効果集計(カードの実効果) =====
const SCALE=(c,a)=>a.category==='input'&&a.effect==='yield'?Math.min(.65,300/c.revenue*.55):a.category==='variety'&&(a.effect==='yield'||a.effect==='price')?Math.min(.5,300/c.revenue*.5):1;
A.mods=function(f){
 const c=BY[f.crop.id],it=f.crop.items.map(i=>BY[i]);if(f.crop.variety)it.push(BY[f.crop.variety]);
 const s=k=>it.filter(a=>a.effect===k).reduce((x,a)=>x+a.value*SCALE(c,a),0);
 const sv=k=>it.filter(a=>a.effect===k).reduce((x,a)=>x+a.value,0);
 const hp=it.filter(a=>a.effect==='heat_pest').reduce((x,a)=>x+a.value,0);
 return {y:Math.min(.5,s('yield')),pr:Math.min(.4,s('price')),lab:Math.max(-.3,sv('labor')),
  heat:Math.min(.7,-sv('heat')-hp/2),cold:Math.min(.7,-sv('cold')),pest:Math.min(.7,-sv('pest')-hp/2),dis:Math.min(.7,-sv('disease')),
  physio:Math.min(.7,-sv('physiological')),drought:Math.min(.7,-sv('drought')),flood:Math.min(.7,-sv('flood')),waste:Math.min(.9,-sv('waste')),fert:sv('fertility')}};
A.machine=function(p,id){return p.machines.some(x=>x.id===id)||p.tmp.some(x=>x.id===id)};
A.houseOk=f=>!!f.house;
// ===== 管理負担・分散(農地拡大の実コスト) =====
A.mgmt=function(m,p){const ha=p.fields.length;let cap=6;for(const s of p.staff)cap+=T.STAFFCAP[s.id]||0;if(p.machines.some(x=>x.id==='M019'))cap+=2;
 if(p.fields.some(f=>f.landId==='LAND003'))cap+=2;
 const regs=new Set(p.fields.map(f=>f.region)).size,parcels=new Set(p.fields.map(f=>f.landId)).size,excess=Math.max(0,ha-cap);
 const cr=p.fields.filter(f=>f.crop).map(f=>BY[f.crop.id].labor),inten=cr.length?clamp(cr.reduce((a,b)=>a+b,0)/cr.length/8,.4,1.6):1;
 const overLab=(.6*excess+.6*Math.max(0,parcels-3))*inten+2.5*Math.max(0,regs-1);
 return {ha,cap,excess,regs,parcels,overLab,inten,eff:1-Math.min(.25,.015*excess*inten),travel:.015*Math.max(0,regs-1)*(p.machines.some(x=>x.id==='M019')?.5:1)}};
// ===== 季節雇用の労働市場(共有): 需要集中で賃金上昇・人材不足 =====
A.wageMult=function(m,p){const L=m.lab||{prev:0},s=m.turn%4;const ls=m.lsc||1,crowd=1+Math.min(.8,.6*Math.max(0,(L.prev-T.LAB_SUPPLY*ls)/(T.LAB_SUPPLY*ls)));
 const trustDisc=A.trust(p)>=70?.9:1,crisis=p.crisis?1.1:1,aid=p.aid&&p.aid>m.turn?.85:1;
 return T.SEASON_WAGE[s]*crowd*trustDisc*crisis*aid*m.env.hireMult*m.env.mac.wage};
A.hireCost=function(m,p,id){const c=BY[id];return Math.round(c.cost*A.wageMult(m,p)*(1-A.synergy(m,p,1))*(1-.03*A.eff(m,p,'candidate_bonus'))*A.dm(m,'wage'))};
A.hireStock=function(m,p,id){const used=(m.lab.used&&m.lab.used[id])||0,cap0=T.LAB_STOCK[id]||0,cap=cap0>=999?cap0:Math.round(cap0*(m.lsc||1));return A.synergy(m,p,1)>0?99:Math.max(0,cap-used)};
// 労働力: 必要量と供給
// 地域協調の仕組み(全員が使える): 共同購入/共同出荷/農機借用は交流した季だけ有効
A.coop=function(m,p){const c=p.coop;return c&&c.turn===m.turn?c:{turn:-1,buy:0,ship:0,lend:0}};
// 資材の規模割引(一括購入): 5ha超の面積に応じて最大8%
A.bulk=function(m,p){return Math.min(m.mode?.15:.08,.008*Math.max(0,p.fields.length-5))};
// 農地の集約度: 最大地域に面積の何割があるか。作業の移動・段取りが減り、労力が下がる
A.cluster=function(p){const n=p.fields.length;if(n<4)return 0;const c={};for(const f of p.fields)c[f.region]=(c[f.region]||0)+1;
 const share=Math.max(...Object.values(c))/n;return Math.max(0,(share-.5)/.5)*Math.min(1,n/8)};
// 水田の経営安定交付金: 基本額(マクロ)に加え、水稲の作付規模(集積)に応じた加算。全員同じ規則
A.riceSub=function(m,p,extraHa){const ha=p.fields.filter(f=>f.crop&&f.crop.id==='C012').length+(extraHa||0);return m.env.mac.sub*60+(m.env.subRice||0)+(ha>=6?5:ha>=3?2.5:0)};
// 稲作の規模メリット: 作付けが増えるほど資材の一括購入・機械の稼働で10a当たり費用が下がる(上限15%)
A.riceScale=function(p,extra){const n=p.fields.filter(f=>f.crop&&f.crop.id==='C012').length+(extra||0);return Math.min(.24,.024*Math.max(0,n-2))};
A.workHa=3;
// 農作業受託: 機械が揃うほど受託面積が増え、1ha当たりの労力は小さくなる(全員共通の規則)
A.workInfo=function(p){const h=id=>p.machines.some(x=>x.id===id);let mf=1;
 for(const x of p.machines){if(x.effect==='labor'&&!x.crop&&x.value<=-.15)mf+=.25;else if(/planting_labor|harvest_labor/.test(x.effect))mf+=.15;if(x.id==='M021'||x.id==='M022')mf+=.3}
 mf=Math.min(2.4,mf);const ha=A.workHa+(h('M022')?2:0)+(h('M021')?1:0)+(h('M004')||h('M009')?1:0);
 return {ha,mf,labor:ha*3.2/(.6+.4*mf),rateBusy:11,rateOff:5}};
// 連作障害: 同じ科を続けて作ると収量が落ちる。稲(水田輪作)・牧草・豆類は影響がなく、牧草と豆類は地力を回復させる
T.FAM={C001:'キク',C002:'キク',C003:'アブラナ',C004:'アブラナ',C006:'アブラナ',C005:'ヒユ',C007:'ナス',C013:'ナス',C014:'ナス',C016:'ナス',C008:'ネギ',C019:'ネギ',C009:'セリ',C010:'イネ科畑',C011:'豆',C012:'稲',C015:'ウリ',C017:'バラ',C018:'ユリ',C020:'牧草'};
A.rotPen=function(f,id){const fam=T.FAM[id],r=f.rot;if(!fam||fam==='稲'||fam==='牧草'||fam==='豆')return 0;
 if(r&&r.fam===fam){return Math.min(.35,(f.house?.14:.10)*(r.n+1))}return r&&r.heal?(r.heal===2?-.10:-.05):0}; // 田畑輪換: 水稲の後は連作障害・病害が切れ、収量が上がる
A.laborNeed=function(m,p){
 const g=p.machines.concat(p.tmp.map(t=>BY[t.id])),gen=Math.min(0,...g.filter(x=>x.effect==='labor'&&!x.crop).map(x=>x.value));
 const sh={planting_labor:.25,harvest_labor:.35,spray_labor:.15,shipping_labor:.15};
 let spec=0;for(const x of g)if(sh[x.effect]&&!x.crop)spec+=x.value*sh[x.effect];
 let need=0;const ex=A.fx(p,'labNeed',1,m);
 p.fields.forEach(f=>{if(!f.crop)return;const c=BY[f.crop.id],md=A.mods(f);
  let cm=0;for(const x of g)if(x.crop===f.crop.id){if(x.effect==='labor')cm+=x.value;else if(sh[x.effect])cm+=x.value*sh[x.effect]}
  const lp=(f.eff.labor_pct||0)/100,evc=(m.env.labCrop&&m.env.labCrop[cidx(f.crop.id)])||1;
  need+=c.labor*Math.max(.2,1+gen+spec+cm+md.lab+lp)*evc});
 const red=p.actives.filter(a=>a.until>m.turn&&BY[a.id].effects.labor_reduction).reduce((x,a)=>x+BY[a.id].effects.labor_reduction,0);
 const wk=p.contracts.some(x=>x.k==='work'&&x.due===m.turn)?A.workInfo(p).labor:0; // 作業受託の労力
 const lend=A.coop(m,p).lend?.9:1,clu=1-.10*A.cluster(p);
 return (need*(1-red)*ex*(m.env.labNeed||1)*A.fx(p,'lm',1,m)*lend*clu)+A.mgmt(m,p).overLab+wk};
A.laborHave=function(m,p){
 let h=10;const nF=Math.max(1,p.fields.length),rs=p.fields.filter(f=>f.crop&&f.crop.id==='C012'||!f.crop&&false).length/nF,hs=p.fields.filter(f=>f.house).length/nF;
 for(const s of p.staff){const c=BY[s.id],yrs=Math.max(0,(m.turn-s.t0)/4),grow=1+Math.min(.3,.06*yrs);let sp=1;if(s.id==='L007')sp=1+.2*rs;if(s.id==='L008')sp=1+.2*hs;h+=c.labor*grow*sp}for(const id of p.seasonal)h+=BY[id].labor*(id==='L014'?1.1:1);
 const b=p.actives.filter(a=>a.until>m.turn&&BY[a.id].effects.labor_bonus).reduce((x,a)=>x+BY[a.id].effects.labor_bonus,0)+A.fx(p,'lb',0,m,true);
 return h*(1+b)*(m.env.labHave||1)};
// 一時効果の取得: kind=lb(加算)/ls,lm(乗算)
A.fx=function(p,kind,def,m,add){let v=def;for(const e of p.fxs||[]){if(e.k===kind&&e.until>m.turn){if(add)v+=e.v;else v*=e.v}}return v};
A.addFx=function(p,k,v,until){(p.fxs=p.fxs||[]).push({k,v,until})};
A.chBonus=function(m,p,ch){let b=0;for(const e of p.fxs||[])if(e.k==='chb'&&e.until>m.turn&&(e.chs.includes('all')||e.chs.includes(ch)))b+=e.v;return b};

// ===== 純資産 =====
A.stockValue=(m,p)=>m.stocks.reduce((a,f)=>a+((p.stocks[f.id]||0)*f.price/10000),0);
A.debt=p=>p.loans.reduce((a,l)=>a+l.bal,0);
A.assetsOf=function(m,p){
 let a=p.cash;
 for(const f of p.fields)if(f.owned)a+=f.price;
 for(const x of p.machines)a+=x.cost*Math.max(0,1-(m.turn-x.t0)/(4*T.LIFE));
 for(const f of p.fields)if(f.house){const c=BY[f.house];a+=c.cost*Math.max(0,1-(m.turn-f.hage)/(4*T.HLIFE))} // ハウスの躯体は機械より長持ち
 for(const k in p.biz)a+=BY[k].cost*.8;
 a+=A.stockValue(m,p);
 for(const l of p.inv)a+=l.t*T.PRICE[cidx(l.c)]/10*.8;
 return a};
A.net=function(m,p){return A.assetsOf(m,p)-A.debt(p)};
A.ranking=function(m){return m.players.map(p=>({id:p.id,name:p.name,net:A.net(m,p),bankrupt:p.bankrupt})).sort((a,b)=>b.net-a.net)};
const logp=(p,t,s)=>{p.log.unshift('T'+t+' '+s);if(p.log.length>40)p.log.pop()};A.logp=logp;
})();
