// ランキング・プロフィール・称号。公式対象は「人間2人以上」のオンライン対戦のみ。3年戦と5年戦は別集計。
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const K=24,BASE=1500;
class RankStore{
 constructor(file){this.file=file;this.d={profiles:{},matches:[],bests:{},recs:[]};if(file&&fs.existsSync(file)){try{this.d=JSON.parse(fs.readFileSync(file,'utf8'))}catch(e){fs.copyFileSync(file,file+'.broken');}}this.d.bests=this.d.bests||{};this.d.recs=this.d.recs||[]}
 save(){if(!this.file)return;const t=this.file+'.tmp';fs.writeFileSync(t,JSON.stringify(this.d));fs.renameSync(t,this.file)}
 register(name){name=String(name||'').trim().slice(0,12);if(!name)throw new Error('名前を入力してください');
  if(Object.values(this.d.profiles).some(p=>p.name===name))throw new Error('その名前はすでに使われています');
  const id=crypto.randomBytes(16).toString('hex');this.d.profiles[id]={name,created:Date.now(),y:{3:this.blank(),5:this.blank()},titles:[]};this.save();return {id,name}}
 blank(){return {games:0,wins:0,profit:0,bestNet:0,rating:BASE,second:0}}
 get(id){return this.d.profiles[id]}
 // 試合結果の反映。entries: [{pid(profile id),net,start,rank,subst(代行手番の割合)}] rank=0が優勝
 record(mid,years,entries,diff){
  if(this.d.matches.some(x=>x.id===mid))return {ok:false,reason:'記録済み'};
  const humans=entries.filter(e=>e.pid&&this.d.profiles[e.pid]);
  if(humans.length<2)return {ok:false,reason:'BOTのみ/1人対戦は公式記録の対象外'};
  const el=humans.filter(e=>e.subst<=.25);  // 手番の25%超をBOTが代行した席は評価対象外
  const Y=String(years)+(diff==='easy'?'e':''),before={};for(const e of el){const y=this.d.profiles[e.pid].y;if(!y[Y])y[Y]=this.blank();before[e.pid]=y[Y].rating}
  for(const e of el){const P=this.d.profiles[e.pid],s=P.y[Y];let delta=0;
   for(const o of el){if(o===e)continue;const exp=1/(1+10**((before[o.pid]-before[e.pid])/400)),act=e.net>o.net?1:e.net<o.net?0:.5;delta+=K*(act-exp)/Math.max(1,el.length-1)*1.5}
   s.rating=Math.round((s.rating+delta)*10)/10;s.games++;if(e.rank===0)s.wins++;if(e.rank===1)s.second++;s.profit+=e.net-e.start;s.bestNet=Math.max(s.bestNet,Math.round(e.net));
   this.titles(P)}
  this.d.matches.push({id:mid,t:Date.now(),years,diff:diff==='easy'?'easy':'normal',n:humans.length,rated:el.length});this.save();return {ok:true,rated:el.length,excluded:humans.length-el.length}}
 titles(P){const add=t=>{if(!P.titles.includes(t))P.titles.push(t)};
  for(const Y of ['3','5','3e','5e']){const s=P.y[Y];if(!s)continue;const lab=(Y.endsWith('e')?'EASY ':'')+Y[0]+'年戦';
   if(s.wins>=1)add(lab+'初優勝');if(s.wins>=10)add(lab+'十勝');if(s.games>=20)add(lab+'ベテラン');if(s.bestNet>=15000)add(lab+'純資産1.5億');if(s.rating>=1700)add(lab+'名人')}}
 board(years,key='rating',limit=50,diff){const e=diff==='easy',Y=String(years)+(e?'e':'');return Object.values(this.d.profiles).filter(p=>p.y[Y]&&p.y[Y].games>0).map(p=>{const s=p.y[Y];return {name:p.name,rating:s.rating,games:s.games,wins:s.wins,winRate:Math.round(s.wins/s.games*1000)/10,profit:Math.round(s.profit),bestNet:s.bestNet,titles:p.titles.filter(t=>t.startsWith((e?'EASY ':'')+years+'年戦'))}}).sort((a,b)=>b[key]-a[key]).slice(0,limit)}
 profile(name){const p=Object.values(this.d.profiles).find(x=>x.name===name);if(!p)return null;return {name:p.name,y:p.y,titles:p.titles}}}

// ---- 長期モードの達成記録: サーバーがエンジンの状態から判定した値だけを受け付ける ----
// 部門(agri/asset/profit/group)×目標額(10億/100億/1,000億)×公式/練習 ごとに、本人の最短ターンを自己ベストとして残す
RankStore.prototype.recordAch=function(e){
 const P=this.d.profiles[e.pid];if(!P)return {ok:false,reason:'プロフィールなし'};
 if(!['agri','asset','profit','group'].includes(e.div)||![1e5,1e6,1e7].includes(e.goal))return {ok:false,reason:'部門・目標が不正'};
 if(!(Number.isInteger(e.turn)&&e.turn>=1))return {ok:false,reason:'ターンが不正'};
 const off=e.official?'o':'p',dif=e.diff==='easy'?'easy':'normal',key=[e.pid,e.mode||'challenge',e.div,e.goal,off].concat(dif==='easy'?['easy']:[]).join('|'),old=this.d.bests[key];
 const rec={pid:e.pid,name:P.name,div:e.div,goal:e.goal,turn:e.turn,year:+(e.turn/4).toFixed(2),label:String(e.label||'').slice(0,12),ha:e.ha|0,staff:e.staff|0,mode:e.mode,official:!!e.official,diff:dif,room:e.room,t:Date.now()};
 this.d.recs.push(rec);if(this.d.recs.length>3000)this.d.recs.shift();
 const better=!old||e.turn<old.turn;if(better)this.d.bests[key]=rec;this.save();return {ok:true,better,best:this.d.bests[key]}};
// 全国ランキング: 本人の最短ターン順。同じターンは同順位(1,1,3…)
RankStore.prototype.lboard=function(div,goal,official,mode,limit=50,diff){mode=mode||'challenge';diff=diff==='easy'?'easy':'normal';
 const off=official?'o':'p',rows=Object.values(this.d.bests).filter(r=>r.div===div&&r.goal===goal&&(r.mode||'challenge')===mode&&(r.diff||'normal')===diff&&(r.official?'o':'p')===off).sort((a,b)=>a.turn-b.turn||a.t-b.t).slice(0,limit);
 let rk=0,prev=null;return rows.map((r,i)=>{if(r.turn!==prev){rk=i+1;prev=r.turn}return {rank:rk,name:r.name,turn:r.turn,year:r.year,label:r.label,ha:r.ha,staff:r.staff,mode:r.mode}})};
RankStore.prototype.lpersonal=function(name){const p=Object.values(this.d.profiles).find(x=>x.name===name);if(!p)return null;
 const id=Object.keys(this.d.profiles).find(k=>this.d.profiles[k]===p);return Object.values(this.d.bests).filter(r=>r.pid===id).map(r=>({mode:r.mode,div:r.div,goal:r.goal,official:r.official,diff:r.diff||'normal',turn:r.turn,year:r.year,label:r.label,ha:r.ha,staff:r.staff}))};
module.exports={RankStore,BASE};
