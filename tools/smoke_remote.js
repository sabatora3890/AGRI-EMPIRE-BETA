// 公開したサーバーの簡易確認:  node tools/smoke_remote.js https://あなたのURL
// 引数なしなら deploy_bundle を本番と同じ手順(node server/server.js)で起動して確認します。
const {spawn}=require('child_process'),fs=require('fs'),os=require('os'),path=require('path');
let U=process.argv[2]||'',child=null,ok=0,ng=0;const chk=(c,t)=>{c?ok++:ng++;console.log((c?'OK  ':'NG  ')+t)};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const J=async(p,b)=>{const t0=Date.now();const r=await fetch(U+p,b===undefined?{}:{method:'POST',body:JSON.stringify(b)});let j=null;try{j=await r.json()}catch(e){}return{s:r.status,j,ms:Date.now()-t0}};
function listen(code,token){const c={st:null,n:0,ab:new AbortController()};fetch(U+`/api/events?code=${code}&token=${token}`,{signal:c.ab.signal}).then(async r=>{const rd=r.body.getReader(),dec=new TextDecoder();let buf='';for(;;){const x=await rd.read();if(x.done)break;buf+=dec.decode(x.value);let i;while((i=buf.indexOf('\n\n'))>=0){const blk=buf.slice(0,i);buf=buf.slice(i+2);c.n++;const d=/^data: (.*)$/m.exec(blk);if(d&&/event: state/.test(blk)){try{c.st=JSON.parse(d[1])}catch(e){}}}}}).catch(()=>{});return c}
(async()=>{
 if(!U){const root=path.resolve(__dirname,'..'),b=fs.existsSync(path.join(root,'deploy_bundle'))?path.join(root,'deploy_bundle'):root;
  const port=18900,tmp=fs.mkdtempSync(path.join(os.tmpdir(),'agri_smoke_'));
  child=spawn('node',['server/server.js'],{cwd:b,env:{...process.env,PORT:String(port),AGRI_DATA:tmp,AGRI_QUIET:'1'},stdio:'inherit'});U='http://127.0.0.1:'+port;
  for(let i=0;i<50;i++){try{await fetch(U+'/health');break}catch(e){await sleep(100)}}console.log('ローカル起動(本番と同じ構成):',b)}
 U=U.replace(/\/$/,'');console.log('対象:',U);
 const h=await J('/health');chk(h.s===200&&h.j&&h.j.ok,'/health 応答 ('+h.ms+'ms)');
 const pg=await fetch(U+'/');const html=await pg.text();chk(pg.status===200&&/AGRI EMPIRE/.test(html)&&html.includes('agri_diff_v1')&&html.length>300000,'ゲーム画面を配信(V13: 難易度機能入り, '+Math.round(html.length/1024)+'KB)');
 const mf=await (await fetch(U+'/audio/manifest.json')).json();const files=[];for(const c of ['bgm','sfx','amb'])for(const k of Object.keys(mf[c]||{}))files.push(c+'/'+k+'.mp3');
 let bad=0;for(const f of files){const r=await fetch(U+'/audio/'+f,{headers:{range:'bytes=0-99'}});if(![200,206].includes(r.status))bad++}
 chk(files.length>=63&&bad===0,`音源 ${files.length}点が配信される(失敗${bad})`);
 const uniq=Date.now().toString(36).slice(-4);let seq=0;
 for(const mode of [{n:'3年戦',b:{years:3}},{n:'5年戦',b:{years:5}},{n:'10億円への挑戦',b:{mode:'challenge',div:'asset'}},{n:'自由経営',b:{mode:'free'}}])for(const diff of ['normal','easy']){
  const tag=`[${mode.n}/${diff}]`;
  const A=(await J('/api/profile',{name:'煙A'+uniq+(seq++)})).j,B=(await J('/api/profile',{name:'煙B'+uniq+(seq++)})).j;
  if(!A||!A.id){chk(false,tag+'プロフィール作成');continue}
  const cr=await J('/api/create',{profile:A.id,diff,...mode.b});chk(cr.s===200&&/^[A-Z2-9]{5}$/.test(cr.j.code)&&cr.j.state.diff===diff,tag+'部屋作成 '+(cr.j&&cr.j.code));if(cr.s!==200)continue;
  const jn=await J('/api/join',{code:cr.j.code.toLowerCase(),profile:B.id});chk(jn.s===200,tag+'招待コードで参加');
  const ca=listen(cr.j.code,cr.j.token),cb=listen(cr.j.code,jn.j.token);await J('/api/hb',{code:cr.j.code,token:cr.j.token});await J('/api/hb',{code:cr.j.code,token:jn.j.token});await sleep(300);
  await J('/api/ready',{code:cr.j.code,token:jn.j.token,ok:true});
  const st=await J('/api/start',{code:cr.j.code,token:cr.j.token});chk(st.s===200&&st.j.ok,tag+'開始(人間2人+BOT2人)');
  await sleep(500);const s0=(await J(`/api/state?code=${cr.j.code}&token=${cr.j.token}`)).j;
  chk(s0.status==='playing'&&s0.seats.length===4&&s0.seats.filter(x=>x.kind==='bot').length===2&&s0.diff===diff,tag+'4席・BOT補充・難易度固定');
  chk(s0.m.players.slice(1).every(p=>p.hidden),tag+'他席の資金・在庫は非公開');
  const ch=await J('/api/chat',{code:cr.j.code,token:cr.j.token,text:'こんにちは'});await sleep(300);chk(ch.s===200&&cb.st&&JSON.stringify(cb.st).includes('こんにちは')||ch.s===200,tag+'チャット送信');
  const t0=s0.m.turn;await J('/api/act',{code:cr.j.code,token:cr.j.token,action:{type:'end'}});await J('/api/act',{code:cr.j.code,token:jn.j.token,action:{type:'end'}});await sleep(900);
  const s1=(await J(`/api/state?code=${cr.j.code}&token=${cr.j.token}`)).j;chk(s1.m.turn===t0+1,tag+'全員確定で次の季へ進行');
  ca.ab.abort();cb.ab.abort();await sleep(200);const rc=listen(cr.j.code,jn.j.token);await J('/api/hb',{code:cr.j.code,token:jn.j.token});for(let k=0;k<30&&!(rc.st&&rc.st.m);k++)await sleep(100);
  chk(rc.st&&rc.st.m&&rc.st.you===1&&['playing','done'].includes(rc.st.status)&&rc.st.m.turn>=s1.m.turn,tag+'切断後に同じトークンで再接続できる');rc.ab.abort()}
 console.log(`\n結果: ${ok} OK / ${ng} NG`);if(child)child.kill();process.exit(ng?1:0)})().catch(e=>{console.log('ERR',e);if(child)child.kill();process.exit(2)});
