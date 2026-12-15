(function(){const A=globalThis.AGRI=globalThis.AGRI||{};
// 状態は整数1個。セーブ/ロードで乱数列を正確に再開できる。
A.rnd=function(m){let t=m.rs=(m.rs+0x6D2B79F5)|0;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296};
A.norm=function(m,mu,sd){let u=1-A.rnd(m),v=A.rnd(m);return mu+sd*Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)};
A.pick=function(m,a){return a[Math.floor(A.rnd(m)*a.length)]};
A.shuffle=function(m,a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(A.rnd(m)*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
})();
