// 席ごとの「見えてよい範囲」だけのゲーム状態(クライアント用ミラー)を作る。自席が index 0 になるよう席番号を回す。
const A=require('../src/load.js');
function clientMatch(m,seat){
 const pm=id=>(id-seat+4)%4,N=m.players.length;
 const c=JSON.parse(JSON.stringify(m));
 delete c.seed;c.rs=0;delete c.env.w;delete c.env.pest;delete c.env.disease;c.tal={};c.log=[];c.dealSeq=undefined;
 const order=[];for(let k=0;k<N;k++)order.push((seat+k)%N);
 c.players=order.map(i=>{const p=c.players[i];
  if(i===seat||m.done){p.id=pm(i);return p}
  return {id:pm(i),name:p.name,type:p.type,style:p.type==='human'?0:p.style,region:p.region,bankrupt:!!p.bankrupt,ready:!!p.ready,hidden:true,cash:0,ap:0,
   fields:m.mode?p.fields.map(f=>({crop:f.crop?{id:f.crop.id}:null,house:f.house?1:null,eff:{}})):p.fields.map(f=>({region:f.region,landId:f.landId,owned:!!f.owned,crop:f.crop?{id:f.crop.id}:null,house:f.house?1:null,eff:{}})),
   staff:p.staff.map(()=>({})),machines:p.machines.map(()=>({})),biz:Object.fromEntries(Object.keys(p.biz).map(k=>[k,1])),
   nb:[{trust:A.trust(p)}],acct:p.acct,loans:[],inv:[],contracts:[],log:[],stocks:{},pend:[],actives:[],tmp:[],seasonal:[],used:[],sell:[],unlocked:[],stats:{},mat:{}}});
 c.orders=c.orders.filter(o=>o.pid===seat).map(o=>Object.assign(o,{pid:0}));
 c.reqs=(c.reqs||[]).filter(o=>o.pid===seat).map(o=>Object.assign(o,{pid:0}));
 for(const f of c.stocks){if(f.owner!=null)f.owner=pm(f.owner);const pol={};for(const k in f.pol)pol[pm(+k)]=f.pol[k];f.pol=pol}
 c.cev=(c.cev||[]).map(e=>{if(e.pids)e.pids=e.pids.map(pm);if(e.got)e.got=e.got.map(pm);if(e.w!=null&&typeof e.w==='number')e.w=pm(e.w);return e});
 if(c.result)c.result=c.result.map(r=>Object.assign({},r,{id:pm(r.id)}));
 if(c.chRes)c.chRes=c.chRes.map(r=>Object.assign({},r,{id:pm(r.id)}));
 c.deals=(m.deals||[]).filter(d=>d.from===seat||d.to===seat).map(d=>{const o=JSON.parse(JSON.stringify(d));o.from=pm(d.from);o.to=pm(d.to);if(o.lender!=null)o.lender=pm(o.lender);return o});
 for(const p of c.players)if(!p.hidden)for(const f of p.fields||[])if(f.lessor!=null)f.lessor=pm(f.lessor);
 for(const p of c.players)if(!p.hidden)for(const x of p.machines||[])if(x.lessor!=null)x.lessor=pm(x.lessor);
 return c}
module.exports={clientMatch};
