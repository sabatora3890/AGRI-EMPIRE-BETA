// AGRI EMPIRE オンライン対戦サーバー(権威サーバー)。外部依存なし(Node標準のみ)。
// 通信: HTTP(JSON) + Server-Sent Events。ゲーム状態はサーバーだけが持つ。クライアントへは「自席の視点」のミラーだけを送る。
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const A=require('../src/load.js');const {RankStore}=require('./rank.js');const {clientMatch}=require('./view.js');
const DATA=process.env.AGRI_DATA||path.join(__dirname,'..','data');
const CFG={port:+process.env.PORT||8787,turnMs:+process.env.AGRI_TURN_MS||150000,grace:+process.env.AGRI_GRACE_MS||8000,hb:+process.env.AGRI_HB_MS||15000,
 rankFile:process.env.AGRI_RANK||path.join(DATA,'ranking.json'),roomDir:process.env.AGRI_ROOMS||path.join(DATA,'rooms'),audio:process.env.AGRI_AUDIO||path.join(__dirname,'..','audio'),html:process.env.AGRI_HTML||path.join(__dirname,'..','dist','play.html')};
fs.mkdirSync(path.dirname(CFG.rankFile),{recursive:true});fs.mkdirSync(CFG.roomDir,{recursive:true});
const rank=new RankStore(CFG.rankFile),rooms={};
const rid=n=>crypto.randomBytes(n).toString('hex');
const CODE_CH='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode=()=>{let c;do{c=Array.from({length:5},()=>CODE_CH[crypto.randomInt(CODE_CH.length)]).join('')}while(rooms[c]);return c};
const ALLOWED=new Set(['end','plant','clear','hire','hirePerm','fire','buyEquip','resched','leaseback','sellEquip','buildHouse','buyLand','sellLand','strategy','business','sellBiz','borrow','repay','trade','cancelOrders','policy','sellPlan','community','contract','opp','choose','stockInput','bulkPlant','bulkHire','bulkHouse','renewEquip','renewHouse','renewAll','autoSet','autoHire','freeEnd','plantMany','plantPlan','autoStaff','quickTurn']);
const BOTNAMES=['田所 剛','宮前 結','森川 歩','村上 蓮'];
const log=(...a)=>{if(!process.env.AGRI_QUIET)console.log(new Date().toISOString(),...a)};
function json(res,code,o){const s=JSON.stringify(o);res.writeHead(code,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(s)}
function body(req){return new Promise((ok,ng)=>{let s='';req.on('data',c=>{s+=c;if(s.length>20000){ng(new Error('too large'));req.destroy()}});req.on('end',()=>{try{ok(s?JSON.parse(s):{})}catch(e){ng(new Error('bad json'))}})})}
const seatOf=(r,token)=>typeof token==='string'?r.seats.findIndex(s=>s.kind==='human'&&s.token===token):-1;
// ---- 永続化(サーバー再起動で部屋が消えないように、変更のたびに保存) ----
const saving=new Set();
function persist(r){if(r.status==='done'){try{fs.unlinkSync(path.join(CFG.roomDir,r.code+'.json'))}catch(e){}return}saving.add(r);if(persist.t)return;persist.t=setTimeout(()=>{persist.t=null;for(const x of saving)writeRoom(x);saving.clear()},300)}
function writeRoom(r){const o={code:r.code,id:r.id,mode:r.mode,div:r.div,diff:r.diff,recd:r.recd,years:r.years,status:r.status,seed:r.seed,official:r.official,start:r.start,humanTurns:r.humanTurns,chat:r.chat,created:r.created,
  seats:r.seats.map(s=>({kind:s.kind,name:s.name,token:s.token,profile:s.profile,sub:s.sub,ok:s.ok})),m:r.m,savedAt:Date.now()};
 const f=path.join(CFG.roomDir,r.code+'.json'),t=f+'.tmp';try{fs.writeFileSync(t,JSON.stringify(o));fs.renameSync(t,f)}catch(e){log('保存失敗',e.message)}}
function restore(){let n=0;for(const f of fs.readdirSync(CFG.roomDir)){if(!f.endsWith('.json'))continue;
  try{const o=JSON.parse(fs.readFileSync(path.join(CFG.roomDir,f),'utf8'));if(o.m)A.save.check(o.m);
   const r=rooms[o.code]={code:o.code,id:o.id,mode:o.mode||null,div:o.div||null,diff:o.diff==='easy'?'easy':'normal',recd:o.recd||{},years:o.years,status:o.status,seed:o.seed,official:o.official,start:o.start,humanTurns:o.humanTurns,chat:o.chat||[],created:o.created,m:o.m,offers:[],
    seats:o.seats.map(s=>Object.assign({},s,{conn:0,sse:[]}))};
   if(r.status==='playing'){r.deadline=Date.now()+CFG.turnMs;r.timer=setTimeout(()=>onDeadline(r),CFG.turnMs)}
   n++}catch(e){log('復旧失敗',f,e.message);try{fs.renameSync(path.join(CFG.roomDir,f),path.join(CFG.roomDir,f+'.broken'))}catch(_){}}}
 if(n)log('復旧した部屋',n)}
// ---- 状態の送信 ----
const alive=s=>s.kind==='human'&&s.conn>0&&Date.now()-(s.hb||0)<CFG.hb;
function subSeat(r,i){const s=r.seats[i];if(r.status!=='playing'||s.kind!=='human')return;s.sub=true;const p=r.m.players[i];
 if(s.subTurn!==r.m.turn&&!p.ready&&!p.bankrupt){s.subTurn=r.m.turn;r.humanTurns[i].sub++;A.botTurn(r.m,i);advance(r)}else pushAll(r)}
const meta=(r,i)=>({code:r.code,status:r.status,you:i,deadline:r.deadline||0,serverNow:Date.now(),years:r.years,mode:r.mode||null,div:r.div||null,diff:r.diff||'normal',
 seats:r.seats.map((s,k)=>({seat:k,kind:s.kind,name:s.name,ok:!!s.ok,connected:s.kind==='human'?alive(s):true,substituting:!!s.sub,ready:r.m?!!r.m.players[k].ready:false})),
 chat:r.chat.filter(c=>c.to<0||c.to===i||c.from===i).slice(-40)});
function full(r,i){const o=meta(r,i);if(r.m){o.m=clientMatch(r.m,i);o.myTurn=r.m.turn}if(r.status==='done')o.result=r.result;return o}
const sendTo=(s,ev,o)=>{const d='event: '+ev+'\ndata: '+JSON.stringify(o)+'\n\n';for(const c of s.sse)c.write(d)};
function pushAll(r,only){r.seats.forEach((s,i)=>{if(s.kind==='human'&&s.sse.length){if(!only||only.includes(i))sendTo(s,'state',full(r,i));else sendTo(s,'meta',meta(r,i))}})}
// ---- ルームの進行 ----
function startRoom(r){
 const players=r.seats.map((s,k)=>{if(s.kind==='empty'){s.kind='bot';s.name=BOTNAMES[k]}return {name:s.name,type:s.kind==='bot'?'bot':'human',style:s.kind==='bot'?(k+r.seed)%7:0}});
 r.m=A.newMatch({seed:r.seed,years:r.mode?undefined:r.years,mode:r.mode||null,div:r.div||null,diff:r.diff,players});r.status='playing';r.start=r.m.players.map(p=>A.net(r.m,p));r.official=r.seats.filter(s=>s.kind==='human').length>=2;
 r.humanTurns=r.seats.map(()=>({n:0,sub:0}));beginTurn(r)}
// 長期モード(10億円/自由経営)で人間が全員切断したら、BOTだけで最後まで自動進行せず一時停止する(自由経営は最長250年=1000季を同期計算してサーバー全体が固まるため)。誰かが再接続すると続きから再開する。
function allGone(r){const h=r.seats.filter(s=>s.kind==='human');return h.length>0&&h.every(s=>!alive(s))}
function beginTurn(r){const m=r.m;if(r.mode&&allGone(r)){clearTimeout(r.timer);r.paused=Date.now();pushAll(r);persist(r);return}r.paused=0;r.deadline=Date.now()+CFG.turnMs;clearTimeout(r.timer);r.timer=setTimeout(()=>onDeadline(r),CFG.turnMs);
 for(let i=0;i<4;i++){const s=r.seats[i];if(m.players[i].bankrupt)continue;
  if(s.kind==='bot')A.botTurn(m,i);
  else{r.humanTurns[i].n++;if(!alive(s))s.sub=true;if(s.sub){s.subTurn=m.turn;r.humanTurns[i].sub++;A.botTurn(m,i)}}}
 advance(r)}
function advance(r){const m=r.m;if(r.status==='playing'&&A.stepIfReady(m)){recAch(r);if(m.done){finish(r);return}beginTurn(r);return}pushAll(r);persist(r)}
function onDeadline(r){if(r.status!=='playing')return;const m=r.m;
 for(let i=0;i<4;i++){const p=m.players[i];if(!p.ready&&!p.bankrupt){A.dealVoidFor(m,i);A.act(m,i,{type:'end'})}}advance(r)}
// 長期モードの達成記録: サーバーが自分で動かしたエンジンの状態だけから判定する(クライアントの申告は一切受け付けない)
function recAch(r){const m=r.m;if(!m||!m.mode)return;r.recd=r.recd||{};
 for(let i=0;i<4;i++){const s=r.seats[i],p=m.players[i];if(s.kind!=='human'||!s.profile||!p.ach)continue;
  const sub=r.humanTurns[i].sub/Math.max(1,r.humanTurns[i].n);
  for(const k of Object.keys(p.ach)){const [div,g]=k.split('@'),goal=+g,key=i+':'+k;if(r.recd[key])continue;
   if(m.mode==='challenge'&&(div!==m.div||goal!==A.GOALS[0]))continue; // 挑戦モードは選んだ部門の10億円だけが記録対象
   const a=p.ach[k];if(a.turn>m.turn)continue;
   r.recd[key]=sub>.25?'excluded':'ok';if(sub>.25)continue; // 手番の25%超をBOTが代行した席は記録しない
   const out=rank.recordAch({pid:s.profile,mode:m.mode,div,goal,turn:a.turn,label:a.label,ha:a.ha,staff:a.staff,official:r.official,room:r.code,diff:r.diff});
   (r.newRecs=r.newRecs||[]).push({seat:i,div,goal,turn:a.turn,better:!!(out&&out.better),official:r.official})}}}
function finish(r){clearTimeout(r.timer);r.status='done';const m=r.m,rk=A.ranking(m);
 if(m.mode){r.result={mode:m.mode,div:m.div,diff:r.diff||'normal',official:r.official,rows:m.mode==='challenge'?(m.chRes||A.chResult(m)).map(x=>({rank:x.rank,seat:x.id,name:x.name,turn:x.turn,val:x.val,bankrupt:x.bankrupt,info:x.info})):rk.map((x,k)=>({rank:k+1,seat:x.id,name:x.name,val:Math.round(x.net),bankrupt:x.bankrupt})),records:r.newRecs||[],
   rating:{ok:false,reason:'長期モードはレーティングを使わず、達成ターンの記録で競います'}};pushAll(r);persist(r);setTimeout(()=>{delete rooms[r.code]},600000);return}
 r.result={ranking:rk.map((x,k)=>({rank:k,seat:x.id,name:x.name,net:Math.round(x.net),bankrupt:x.bankrupt})),official:r.official,years:r.years,diff:r.diff||'normal'};
 const entries=rk.map((x,k)=>{const s=r.seats[x.id];return s.kind==='human'&&s.profile?{pid:s.profile,net:x.net,start:r.start[x.id],rank:k,subst:r.humanTurns[x.id].sub/Math.max(1,r.humanTurns[x.id].n)}:null}).filter(Boolean);
 r.result.rating=r.official?rank.record(r.code+':'+r.id,r.years,entries,r.diff):{ok:false,reason:'BOTのみ/1人対戦は公式記録の対象外'};
 pushAll(r);persist(r);setTimeout(()=>{delete rooms[r.code]},600000)}
// ---- HTTP ----
const need=(q,st)=>{const r=rooms[String(q.code||'').toUpperCase()],i=r?seatOf(r,q.token):-1;if(i<0)throw new Error('認証できません');if(st&&r.status!==st)throw new Error(st==='playing'?'対戦中ではありません':'ロビーではありません');return [r,i]};
const routes={
 async 'POST /api/profile'(q){return rank.register(q.name)},
 async 'POST /api/create'(q){const P=rank.get(q.profile);const years=+q.years===5?5:3;const mode=['challenge','free'].includes(q.mode)?q.mode:null,div=mode==='challenge'?(['agri','asset','profit','group'].includes(q.div)?q.div:'agri'):null;const code=newCode(),token=rid(12);
  const diff=q.diff==='easy'?'easy':'normal';const r=rooms[code]={code,id:rid(4),years,mode,div,diff,recd:{},status:'lobby',seed:crypto.randomInt(1,2**31-1),chat:[],offers:[],created:Date.now(),
   seats:[{kind:'human',name:(P&&P.name)||String(q.name||'農家').slice(0,12),token,profile:P?q.profile:null,conn:0,sse:[],ok:true},...[1,2,3].map(()=>({kind:'empty',name:'',sse:[]}))]};
  persist(r);return {code,token,seat:0,state:full(r,0)}},
 async 'POST /api/join'(q){const r=rooms[String(q.code||'').toUpperCase()];if(!r)throw new Error('部屋が見つかりません');if(r.status!=='lobby')throw new Error('すでに開始しています');
  const k=r.seats.findIndex(s=>s.kind==='empty');if(k<0)throw new Error('満席です');const P=rank.get(q.profile);
  if(P&&r.seats.some(s=>s.profile===q.profile))throw new Error('同じプロフィールで二重参加はできません');
  const nm=(P&&P.name)||String(q.name||'農家').slice(0,12);if(r.seats.some(s=>s.kind==='human'&&s.name===nm))throw new Error('同じ名前の人がすでにいます');
  const token=rid(12);r.seats[k]={kind:'human',name:nm,token,profile:P?q.profile:null,conn:0,sse:[],ok:false};pushAll(r);persist(r);return {code:r.code,token,seat:k,state:full(r,k)}},
 async 'POST /api/hb'(q){const [r,i]=need(q);const s=r.seats[i];s.hb=Date.now();if(s.sub&&r.status==='playing'&&s.conn>0){s.sub=false;pushAll(r)}return {ok:true,t:Date.now()}},
 async 'POST /api/setdiff'(q){const [r,i]=need(q,'lobby');if(i!==0)throw new Error('難易度を変えられるのは部屋主だけです');r.diff=q.diff==='easy'?'easy':'normal';r.seats.forEach(x=>{if(x.kind==='human')x.ok=x===r.seats[0]});pushAll(r);persist(r);return {ok:true,diff:r.diff}},
 async 'POST /api/ready'(q){const [r,i]=need(q,'lobby');r.seats[i].ok=!!q.ok;pushAll(r);persist(r);return {ok:true}},
 async 'POST /api/leave'(q){const [r,i]=need(q,'lobby');if(i===0){for(const s of r.seats)if(s.sse)for(const c of s.sse){try{c.write('event: closed\ndata: {}\n\n');c.end()}catch(e){}}delete rooms[r.code];try{fs.unlinkSync(path.join(CFG.roomDir,r.code+'.json'))}catch(e){}return {ok:true}}
  r.seats[i]={kind:'empty',name:'',sse:[]};pushAll(r);persist(r);return {ok:true}},
 async 'POST /api/start'(q){const [r,i]=need(q,'lobby');if(i!==0)throw new Error('開始できるのは部屋主だけです');
  if(r.seats.some((s,k)=>s.kind==='human'&&k>0&&!s.ok))throw new Error('準備ができていない参加者がいます');startRoom(r);return {ok:true}},
 async 'POST /api/act'(q){const [r,i]=need(q,'playing');
  const a=q.action;if(!a||typeof a!=='object'||!ALLOWED.has(a.type))throw new Error('不正な操作です');
  if(a.type==='freeEnd'&&i!==0)throw new Error('自由経営を終了できるのは部屋主だけです');const act=JSON.parse(JSON.stringify(a));delete act.pid;
  if(act.type==='end'&&!r.m.players[i].ready)A.dealVoidFor(r.m,i);
  const res=A.act(r.m,i,act);
  if(act.type==='end'&&res.ok){r.seats[i].sub=false;advance(r);return {res}}
  if(act.type==='freeEnd'&&res.ok&&r.m.done&&r.status==='playing'){recAch(r);finish(r);return {res}}
  persist(r);pushAll(r,[i]);return {res,state:full(r,i)}},
 async 'POST /api/deal'(q){const [r,i]=need(q,'playing');const to=+q.to;if(!Number.isInteger(to)||to===i||to<0||to>3||r.seats[to].kind!=='human')throw new Error('相手が不正です(人間のプレイヤーのみ)');
  if(!q.deal||typeof q.deal!=='object')throw new Error('取引の内容がありません');const res=A.dealPropose(r.m,i,to,q.deal);if(!res.ok)throw new Error(res.msg);
  persist(r);pushAll(r,[i,to]);return {res}},
 async 'POST /api/deal/respond'(q){const [r,i]=need(q,'playing');const d=(r.m.deals||[]).find(x=>x.id===+q.id);
  const res=A.dealRespond(r.m,i,+q.id,!!q.accept);const ids=d?[d.from,d.to]:[i];persist(r);pushAll(r,ids);if(!res.ok)throw new Error(res.msg);return {res}},
 async 'POST /api/deal/cancel'(q){const [r,i]=need(q,'playing');const res=A.dealCancel(r.m,i,+q.id);if(!res.ok)throw new Error(res.msg);persist(r);pushAll(r,[i]);return {res}},
 async 'POST /api/chat'(q){const [r,i]=need(q);const text=String(q.text||'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,80);if(!text)throw new Error('メッセージが空です');
  const s=r.seats[i],now=Date.now();s.chatT=(s.chatT||[]).filter(t=>now-t<10000);if(s.chatT.length>=6)throw new Error('送信が速すぎます');s.chatT.push(now);
  const to=q.to==null||q.to===''||+q.to<0?-1:+q.to;if(to>=0&&(!Number.isInteger(to)||to>3||r.seats[to].kind!=='human'))throw new Error('宛先が不正です');
  r.chat.push({id:(r.chatSeq=(r.chatSeq||0)+1),t:now,from:i,name:s.name,to,text});if(r.chat.length>200)r.chat.shift();pushAll(r,[]);persist(r);return {ok:true}},
};
function sse(req,res,r,i){res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store',connection:'keep-alive','x-accel-buffering':'no'});const s=r.seats[i];s.sse.push(res);s.conn++;s.sub=false;s.hb=Date.now();if(r.paused&&r.status==='playing'){r.paused=0;beginTurn(r)}
 sendTo({sse:[res]},'state',full(r,i));pushAll(r,[i]);
 const hb=setInterval(()=>res.write(': hb\n\n'),15000);
 req.on('close',()=>{clearInterval(hb);s.sse=s.sse.filter(x=>x!==res);s.conn=Math.max(0,s.conn-1);
  if(s.conn===0){if(r.status==='lobby'){setTimeout(()=>{if(s.conn===0&&r.status==='lobby'&&r.seats[i]===s){if(i===0){delete rooms[r.code]}else{r.seats[i]={kind:'empty',name:'',sse:[]};pushAll(r)}}},30000);pushAll(r);return}
   setTimeout(()=>{if(!alive(s))subSeat(r,i)},CFG.grace);pushAll(r)}})}
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
const server=http.createServer(async(req,res)=>{
 const wh=res.writeHead.bind(res);res.writeHead=(c,h)=>wh(c,Object.assign({},CORS,h||{}));
 if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
 try{const u=new URL(req.url,'http://x');
  if(req.method==='GET'&&u.pathname==='/api/events'){const r=rooms[(u.searchParams.get('code')||'').toUpperCase()],i=r?seatOf(r,u.searchParams.get('token')):-1;if(i<0)return json(res,401,{error:'認証できません'});return sse(req,res,r,i)}
  if(req.method==='GET'&&u.pathname==='/api/state'){const r=rooms[(u.searchParams.get('code')||'').toUpperCase()],i=r?seatOf(r,u.searchParams.get('token')):-1;if(i<0)return json(res,401,{error:'認証できません'});r.seats[i].sub=false;r.seats[i].hb=Date.now();return json(res,200,full(r,i))}
  if(req.method==='GET'&&u.pathname==='/api/ranking'){const y=+u.searchParams.get('years')===5?5:3;return json(res,200,{years:y,board:rank.board(y,u.searchParams.get('key')||'rating',50,u.searchParams.get('diff')==='easy'?'easy':'normal')})}
  if(req.method==='GET'&&u.pathname==='/api/lrank'){const g=u.searchParams,mode=g.get('mode')==='free'?'free':'challenge',goal=+g.get('goal')||1e5;const diff=g.get('diff')==='easy'?'easy':'normal';return json(res,200,{mode,diff,div:g.get('div')||'agri',goal,official:g.get('official')!=='0',board:rank.lboard(g.get('div')||'agri',goal,g.get('official')!=='0',mode,50,diff)})}
  if(req.method==='GET'&&u.pathname==='/api/lplayer'){const p=rank.lpersonal(u.searchParams.get('name'));return p?json(res,200,{name:u.searchParams.get('name'),bests:p}):json(res,404,{error:'見つかりません'})}
  if(req.method==='GET'&&u.pathname==='/api/player'){const p=rank.profile(u.searchParams.get('name'));return p?json(res,200,p):json(res,404,{error:'見つかりません'})}
  if(req.method==='GET'&&u.pathname.startsWith('/audio/')){const rel=decodeURIComponent(u.pathname.slice(7));if(!/^(manifest\.json|(bgm|sfx|amb)\/[a-z_0-9]+\.mp3)$/.test(rel)){res.writeHead(404);return res.end()}
   const fp=path.join(CFG.audio,rel);let st;try{st=fs.statSync(fp)}catch(e){res.writeHead(404);return res.end()}
   const h={'content-type':rel.endsWith('.json')?'application/json; charset=utf-8':'audio/mpeg','cache-control':'public, max-age=86400','accept-ranges':'bytes'};
   const rg=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');if(rg){const a=rg[1]?+rg[1]:0,b=rg[2]?Math.min(+rg[2],st.size-1):st.size-1;if(a>b||a>=st.size){res.writeHead(416,{'content-range':'bytes */'+st.size});return res.end()}
    res.writeHead(206,{...h,'content-range':`bytes ${a}-${b}/${st.size}`,'content-length':b-a+1});return fs.createReadStream(fp,{start:a,end:b}).pipe(res)}
   res.writeHead(200,{...h,'content-length':st.size});return fs.createReadStream(fp).pipe(res)}
  if(req.method==='GET'&&(u.pathname==='/'||u.pathname==='/index.html'||u.pathname==='/play.html')){res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-cache'});return res.end(fs.readFileSync(CFG.html))}
  if(req.method==='GET'&&u.pathname==='/health')return json(res,200,{ok:true,online:true,rooms:Object.keys(rooms).length});
  const h=routes[req.method+' '+u.pathname];if(!h)return json(res,404,{error:'not found'});
  const q=await body(req);const out=await h(q);json(res,200,out)}
 catch(e){json(res,400,{error:e.message})}});
restore();
setInterval(()=>{for(const r of Object.values(rooms)){if(r.paused&&Date.now()-r.paused>2*3600e3){clearTimeout(r.timer);try{fs.unlinkSync(path.join(CFG.roomDir,r.code+'.json'))}catch(e){}delete rooms[r.code];continue}if(r.status!=='playing')continue;for(let i=0;i<4;i++){const s=r.seats[i];if(s.kind!=='human')continue;if(!alive(s)&&!s.sub&&s.hbSeen){subSeat(r,i)}if(alive(s))s.hbSeen=true}}},1000).unref();
module.exports={server,CFG,rank,rooms,restore};
if(require.main===module)server.listen(CFG.port,'0.0.0.0',()=>log('AGRI EMPIRE server on',CFG.port));
