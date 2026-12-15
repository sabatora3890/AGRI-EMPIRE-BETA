// Node用ローダ（ブラウザでは同じファイルを連結して読み込む）
for(const f of ['data','rng','events','engine','actions','resolve','deals','long','assist','bot','save'])try{require('./'+f+'.js')}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!/\.\/(bot|save)\.js/.test(e.message))throw e}
module.exports=globalThis.AGRI;
