(function(){'use strict';
// ================================================================
// V13 共通の補助機能(3年戦・5年戦・10億円挑戦・自由経営、NORMAL/EASYのすべてで使える)
//  - 予想利益、おすすめ、4種類の栽培プラン、自動配置、自動雇用、まとめ作付け
//  - すべて A.act の行動(AC.*)として実行されるので、人間もBOTも同じ規則・同じ結果になる(補助機能による隠れた補正はない)
// ================================================================
const A=globalThis.AGRI,BY=A.BY,T=A.T,AC=A.ACT,cidx=A.cidx,ok=A.ok,ng=A.ng;
// V13.1: 自動経営(プラン・おまかせ・自動雇用・自動運用)はEASY専用。NORMALではエンジンが実行を拒否する(オンラインも同じ)
A.isEasy=m=>!!m&&m.diff==='easy';const EZ='この機能はEASYモード専用です。NORMALでは作物・資材・雇用を自分で選んでください';
A.PLANS={steady:{name:'安定',desc:'リスクの低い作物を優先。天候や病害に強く、収入のぶれが小さい'},
 profit:{name:'高収益',desc:'1季あたりの予想利益が最大の作物を優先'},
 labor:{name:'省力',desc:'労力あたりの利益が大きい作物を優先。人手が足りないときに向く'},
 rotate:{name:'短期回転',desc:'収穫までが短い作物を優先。資金が早く戻る'}};
A.PLAN_KEYS=['steady','profit','labor','rotate'];
const RAW=j=>((T.PD[j]||0)+(T.DD[j]||0))/.6*.5+Math.max((T.HEAT[j]||0)/2,(T.COLD[j]||0))*.5;
A.cropRisk=j=>{const all=A.CROPS.map((c,i)=>RAW(i)).sort((a,b)=>a-b),r=RAW(j);return r<=all[6]?1:r<=all[13]?2:3};
// 1圃場に1作物を植えるときの費用(AC.plant と同じ式。資材・品種は items/variety で加算)
A.plantCost=function(m,p,c,items,variety){let cost=Math.round(c.cost*(1-.25*(1-(m.env.cost.seed||1)))*(c.id==='C012'?1-A.riceScale(p,1):1)*A.dm(m,'input'));
 const d=A.eff(m,p,'input_discount')+A.eff(m,p,'product_discount')+A.synergy(m,p,3);
 for(const id of items||[]){const it=BY[id];if(it&&!(p.mat&&p.mat[id]>0))cost+=Math.round(it.cost*(1-Math.min(.5,d))*A.dm(m,'input'))}
 if(variety&&BY[variety])cost+=Math.round(BY[variety].cost*(m.env.cost.seed||1)*(1-A.synergy(m,p,2))*A.dm(m,'input'));
 return Math.round(cost*(1-A.bulk(m,p)))};
// 予想(目安): 需要・ハウス・連作・資材・難易度の収量補正を反映。天候・価格の変動・人手不足は含まない
A.estCrop=function(m,p,f,c,items,variety){const j=cidx(c.id),hy=f.house?T.HOUSE[f.house].y:1,rot=A.rotPen(f,c.id);
 let ys=0;for(const id of items||[]){const it=BY[id];if(it&&it.effect==='yield')ys+=it.value*Math.min(.65,300/c.revenue*.55)}
 if(variety&&BY[variety]&&BY[variety].effect==='yield')ys+=BY[variety].value*Math.min(.5,300/c.revenue*.5);
 const rev=c.revenue*m.env.dm[j]*hy*(1+ys-rot+(f.eff.yield_pct||0)/100)*A.dm(m,'yield'),cost=A.plantCost(m,p,c,items,variety);
 return {rev,cost,prof:rev-cost,per:(rev-cost)/c.turns,risk:A.cropRisk(j),labor:c.labor,turns:c.turns}};
// 作付けできるか(理由つき)
A.cropWhy=function(m,p,f,c){const s=m.turn%4;if(T.FAC_CROPS.has(c.id)&&!f.house)return 'ハウスが必要';if(!c.seasons.includes(s))return '季節外';if(m.turn+c.turns>m.years*4)return '終了に間に合わない';if(f.lease&&m.turn+c.turns>f.lease)return '賃借期間外';return ''};
// 資材のおすすめ: 収量・価格に効く資材のうち、予想の増収が費用を上回るものを枠ごとに1つ
A.bestItems=function(m,p,f,c){const out=[],d=A.eff(m,p,'input_discount')+A.eff(m,p,'product_discount')+A.synergy(m,p,3),j=cidx(c.id),base=c.revenue*m.env.dm[j]*(f.house?T.HOUSE[f.house].y:1)*A.dm(m,'yield');
 const slots={};for(const it of A.CARDS)if(it.category==='input'&&(it.effect==='yield'||it.effect==='price')){
  const own=p.mat&&p.mat[it.id]>0,cost=own?0:Math.round(it.cost*(1-Math.min(.5,d))*A.dm(m,'input')),gain=base*it.value*(it.effect==='yield'?Math.min(.65,300/c.revenue*.55):1),net=gain-cost;
  if(net>0&&(!slots[it.slot]||net>slots[it.slot].net))slots[it.slot]={id:it.id,net,gain,cost}}
 for(const k in slots)out.push(slots[k]);return out};
// ---- 4種類の栽培プラン ----
A.planScore=function(plan,e,c,used){const sat=1-.06*(used||0);
 if(plan==='steady')return e.per*(e.risk===1?1:e.risk===2?.8:.45)*sat;
 if(plan==='labor')return e.per/Math.max(1,c.labor)*sat;
 if(plan==='rotate')return e.per*(c.turns<=1?1.25:c.turns===2?1:.7)*sat;
 return e.per*sat};
A.wageNow=(m,p)=>p.staff.reduce((a,x)=>a+BY[x.id].cost/4,0)*(p.staffRaise||1)*m.env.mac.wage*A.dm(m,'wage');
// 計画の作成(状態は変えない): scope=landId なら その農地だけ。keep=手元に残す資金
A.planList=function(m,p,plan,o){o=o||{};const rows=[],used={};let cash=p.cash-(o.keep==null?A.wageNow(m,p)+60:o.keep);
 for(let i=0;i<p.fields.length;i++){const f=p.fields[i];if(f.crop||f.building)continue;if(o.landId&&f.landId!==o.landId)continue;if(o.fields&&!o.fields.includes(i))continue;
  let best=null;for(const c of A.CROPS){if(A.cropWhy(m,p,f,c))continue;if(c.id==='C020'&&plan!=='steady')continue;
   const bi=o.items?A.bestItems(m,p,f,c).map(x=>x.id):[],e=A.estCrop(m,p,f,c,bi),sc=A.planScore(plan,e,c,used[c.id]);
   if(e.prof<=0||e.cost>cash)continue;if(!best||sc>best.sc)best={c,e,sc,items:bi}}
  if(best){rows.push({field:i,crop:best.c.id,items:best.items,cost:best.e.cost,rev:best.e.rev,prof:best.e.prof,turns:best.c.turns,per:best.e.per});used[best.c.id]=(used[best.c.id]||0)+1;cash-=best.e.cost}}
 return {rows,cost:rows.reduce((a,r)=>a+r.cost,0),prof:rows.reduce((a,r)=>a+r.prof,0),per:rows.reduce((a,r)=>a+r.per,0),avgTurns:rows.length?rows.reduce((a,r)=>a+r.turns,0)/rows.length:0,n:rows.length}};
AC.plantMany=(m,p,a)=>{let n=0,fail='',cost=0;for(const r of (a.list||[]).slice(0,5000)){const c0=p.cash,res=AC.plant(m,p,{field:r.field,crop:r.crop,items:r.items||[],variety:r.variety||undefined});if(res.ok){n++;cost+=c0-p.cash}else{fail=res.msg;if(/資金/.test(res.msg))break}}
 return n?ok(n+'圃場に作付け(費用'+Math.round(cost)+'万円)'):ng(fail||'作付けできる圃場がありません')};
AC.plantPlan=(m,p,a)=>{if(!A.isEasy(m))return ng(EZ);if(!A.PLANS[a.plan])return ng('プランが不正です');const pl=A.planList(m,p,a.plan,{landId:a.landId,items:!!a.items,keep:a.keep});if(!pl.n)return ng('植えられる作物がありません(季節・資金・空き圃場を確認)');
 const r=AC.plantMany(m,p,{list:pl.rows});return r.ok?ok(A.PLANS[a.plan].name+'プランで'+pl.n+'圃場に作付け(予想利益 約'+Math.round(pl.prof)+'万円)'):r};
// ---- 自動雇用: 今の作付けに必要な労力が不足していれば、1人あたりの費用が安い順に補う ----
AC.autoStaff=(m,p,a)=>{if(!A.isEasy(m))return ng(EZ);const mode=a&&a.mode==='perm'?'perm':'seasonal';let n=0,fail='';const hired=[];
 for(let g=0;g<80;g++){const need=A.laborNeed(m,p),have=A.laborHave(m,p);if(have>=need*1.02)break;
  let opts;if(mode==='seasonal'&&p.seasonal.length<A.cap(m,p,'seasonal'))opts=A.CARDS.filter(c=>c.category==='labor'&&c.contract==='seasonal'&&A.hireStock(m,p,c.id)>0).map(c=>({c,u:A.hireCost(m,p,c.id)/c.labor})).sort((x,y)=>x.u-y.u);
  else opts=A.CARDS.filter(c=>c.category==='labor'&&c.contract==='permanent'&&['L003','L004','L005'].includes(c.id)&&(!A.limOf(m,p,c.id)||p.staff.filter(x=>x.id===c.id).length<A.limOf(m,p,c.id))).map(c=>({c,u:c.cost/c.labor})).sort((x,y)=>x.u-y.u);
  if(!opts.length){fail='雇用できる人材がありません';break}
  const o=opts[0],r=AC[o.c.contract==='seasonal'?'hire':'hirePerm'](m,p,{card:o.c.id});if(!r.ok){fail=r.msg;break}n++;hired.push(o.c.name)}
 return n?ok(n+'人を雇用しました（必要 '+A.laborNeed(m,p).toFixed(0)+' / 確保 '+A.laborHave(m,p).toFixed(0)+'）'):(A.laborHave(m,p)>=A.laborNeed(m,p)*1.02?ok('労力は足りています'):ng(fail||'雇用できませんでした'))};
// ---- おすすめ表示 ----
// 設備: 今の作付けで減らせる労力の価値(1労力=3万円/季)から維持費を引いた回収期間(季)。作付け中の作物に効くものだけ
A.recEquip=function(m,p){const out={},need=Math.max(A.laborNeed(m,p),p.fields.length*6),sh={labor:1,planting_labor:.25,harvest_labor:.35,spray_labor:.15,shipping_labor:.15},left=Math.max(1,m.years*4-m.turn);
 const grow={};p.fields.forEach(f=>{if(f.crop)grow[f.crop.id]=(grow[f.crop.id]||0)+1});const tot=Math.max(1,p.fields.length);
 for(const c of A.CARDS){if(c.category!=='equipment'||/^M01[1-4]$/.test(c.id)||c.auction||p.machines.some(x=>x.id===c.id)||!sh[c.effect])continue;
  const share=c.crop?(grow[c.crop]||0)/tot:1;if(share<=0)continue;const gain=Math.abs(c.value)*sh[c.effect]*need*share*3-c.upkeep/4,cost=Math.round(c.cost*(m.env.cost[c.id]||1)*A.dm(m,'equip'));
  if(gain<=0)continue;const pb=cost/gain;if(pb<=Math.min(left*.8,12))out[c.id]={pb,text:'労力を約'+(Math.abs(c.value)*sh[c.effect]*need*share).toFixed(0)+'減らし、約'+pb.toFixed(1)+'季で元が取れます'}}
 const arr=Object.entries(out).sort((a,b)=>a[1].pb-b[1].pb).slice(0,3),r={};arr.forEach(([k,v])=>r[k]=v);return r};
// 人材: 労力が足りないとき、1労力あたりの費用が最も安い人材
A.recLabor=function(m,p){const r={},need=A.laborNeed(m,p),have=A.laborHave(m,p);if(have>=need*1.02)return r;const gap=need-have;
 const s=A.CARDS.filter(c=>c.category==='labor'&&c.contract==='seasonal'&&A.hireStock(m,p,c.id)>0).map(c=>({c,u:A.hireCost(m,p,c.id)/c.labor})).sort((x,y)=>x.u-y.u)[0];
 if(s)r[s.c.id]={text:'今季は労力があと約'+gap.toFixed(0)+'足りません。季節雇用では最も安い人材です'};
 const q=A.CARDS.filter(c=>c.category==='labor'&&c.contract==='permanent'&&['L003','L004','L005'].includes(c.id)).sort((x,y)=>x.cost/x.labor-y.cost/y.labor)[0];if(q&&(m.years*4-m.turn)>=4)r[q.id]={text:'長く使うなら常勤で最も割安('+q.cost+'万円/年・労力'+q.labor+')'};
 return r};
// ---- まとめて確定: 作付け・雇用をしてから季を確定する(操作回数を減らす) ----
AC.quickTurn=(m,p,a)=>{if(!A.isEasy(m))return ng(EZ);const plan=A.PLANS[a.plan]?a.plan:'profit',r1=AC.plantPlan(m,p,{plan,items:true}),r2=AC.autoStaff(m,p,{mode:'seasonal'});return ok((r1.ok?r1.msg:'作付けなし')+' / '+(r2.msg||''))};
// 長期モードの自動運用・常勤の自動採用もEASY専用(一括作付け・一括雇用・ハウス一括・設備更新など、自分で選ぶ一括操作はNORMALでも使える)
for(const k of ['autoSet','autoHire']){const f=AC[k];if(f)AC[k]=(m,p,a)=>A.isEasy(m)?f(m,p,a):ng(EZ)}
{const ar=A.autoRun;if(ar)A.autoRun=(m,p)=>{if(A.isEasy(m))ar(m,p)}}
})();
