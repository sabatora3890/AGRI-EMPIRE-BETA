(function(){const A=globalThis.AGRI;
// ===== セーブ: JSON + 整合チェック + 破損時のバックアップ復旧 =====
const FMT='AGRI-SAVE',VER=29;
const hash=s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)}return(h>>>0).toString(16)};
const S=A.save={KEY:'agri_empire_v29_',FMT,VER,
 pack(m,meta){const body=JSON.stringify(m.mode?S.fold(m):m);return JSON.stringify({fmt:FMT,ver:VER,t:Date.now(),meta:meta||{},sum:hash(body),body})},
 unpack(str){let o;try{o=JSON.parse(str)}catch(e){throw new Error('セーブデータを読み取れません')}
  if(!o||o.fmt!==FMT)throw new Error('AGRI EMPIREのセーブではありません');
  if(o.ver>VER)throw new Error('新しいバージョンのセーブです');
  if(hash(o.body)!==o.sum)throw new Error('セーブデータが破損しています');
  const m=JSON.parse(o.body);S.unfold(m);S.check(m);return m},
 // 長期モードの圃場は同一内容が大量に並ぶため、辞書方式で圧縮して保存する(可逆)
 fold(m){return Object.assign({},m,{players:m.players.map(p=>{const d=[],ix=new Map(),fi=[];for(const f of p.fields){const j=JSON.stringify(f);let k=ix.get(j);if(k===undefined){k=d.length;ix.set(j,k);d.push(j)}fi.push(k)}return Object.assign({},p,{fields:undefined,fz:{d,i:fi}})})})},
 unfold(m){for(const p of m.players)if(p.fz){p.fields=p.fz.i.map(i=>JSON.parse(p.fz.d[i]));delete p.fz}},
 check(m){const bad=x=>{throw new Error('セーブの整合性エラー: '+x)};
  if(!m||m.v!==29)bad('版');if(!Array.isArray(m.players)||m.players.length<1||m.players.length>4)bad('人数');
  if(!Number.isInteger(m.turn)||m.turn<0||m.turn>m.years*4)bad('手番');if(!(m.mode?(Number.isInteger(m.years)&&m.years>=1&&m.years<=A.CAPYEARS):[3,5].includes(m.years)))bad('年数');if(m.mode)A.relink(m);
  for(const p of m.players){if(!Number.isFinite(p.cash)||!Array.isArray(p.fields)||!p.fields.length&&!p.bankrupt)bad('プレイヤー');
   for(const f of p.fields)if(f.crop&&!A.BY[f.crop.id])bad('作物');
   for(const k in p.stocks)if(!Number.isFinite(p.stocks[k])||p.stocks[k]<0)bad('株式')}
  if(!m.env||!m.stocks||m.stocks.length!==8)bad('環境')},
 // ストレージ(アダプタ差し替え可: テスト用/ブラウザlocalStorage)
 store:null,
 mem(){const d={};return{getItem:k=>k in d?d[k]:null,setItem:(k,v)=>{d[k]=v},removeItem:k=>{delete d[k]},_d:d}},
 st(){return S.store||(S.store=(typeof localStorage!=='undefined'?localStorage:S.mem()))},
 write(slot,m,meta){const s=S.pack(m,meta),st=S.st(),k=S.KEY+slot;
  try{const prev=st.getItem(k);if(prev)st.setItem(k+'.bak',prev);st.setItem(k,s);return {ok:true}}
  catch(e){return {ok:false,msg:'保存できませんでした（容量不足またはプライベートブラウズ）',export:s}}},
 read(slot){const st=S.st(),k=S.KEY+slot;let err=null;
  for(const key of [k,k+'.bak']){try{const s=st.getItem(key);if(!s)continue;const m=S.unpack(s);return {ok:true,m,recovered:key!==k}}catch(e){err=e.message}}
  return {ok:false,msg:err||'セーブがありません'}},
 info(slot){const st=S.st(),s=st.getItem(S.KEY+slot);if(!s)return null;try{const o=JSON.parse(s);return Object.assign({t:o.t},o.meta)}catch(e){return {broken:true}}},
 remove(slot){const st=S.st();st.removeItem(S.KEY+slot);st.removeItem(S.KEY+slot+'.bak')}};
})();
