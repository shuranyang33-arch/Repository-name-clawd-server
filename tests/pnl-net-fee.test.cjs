const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
// 江月 2026-12-29：13099 分批买、13601 一次卖，页面显示赚很多，卖掉却上小报说亏。盈亏要先扣掉现在全卖的手续费
for(const f of ['clawd2/index.html','mobile.html'])test(f+': shown P/L equals what a full sale really gives',()=>{
  const s=fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  const fee=vm.runInNewContext(s.match(/const TRADE_FEE=[^;]*;/)[0]+s.match(/const tradeFee=[^;]*;/)[0]+'tradeFee');
  const expr=(f==='mobile.html'?s.match(/pf=(Math\.round\([^;]*?\/100);/):s.match(/,profit=(Math\.round\(\(pos\.n\*price.*?\/100),/))[1];
  let c=0;for(let k=0;k<34;k++){const a=(k<33?3:1)*13099;c+=a+fee(a)}
  const shown=vm.runInNewContext(expr,{Math,tradeFee:fee,price:13601,pos:{n:100,c},p:{n:100,c},r:{price:13601}});
  assert.equal(shown,Math.round((1360100-fee(1360100)-c)*100)/100);
});
// 江月 2026-12-30：大单手续费吃掉 153 万还没写明。现在统一 0.3%，卡片把每一笔列成账单
for(const f of ['clawd2/index.html','mobile.html'])test(f+': flat 0.3% fee and an itemised sell-all bill',()=>{
  const s=fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  const code=s.match(/const TRADE_FEE=[^;]*;/)[0]+s.match(/const tradeFee=[^;]*;/)[0]+s.match(/const sellBill=[\s\S]*?return box\};/)[0]+s.match(/const maxBuyShares=[\s\S]*?return n\};/)[0];
  const el=(t,c,x)=>({t:x||'',k:[],append(...a){this.k.push(...a)},appendChild(a){this.k.push(a)}});
  const {bill,fee,max}=vm.runInNewContext(code+'({bill:sellBill,fee:tradeFee,max:maxBuyShares})',{Math,L3:a=>a,el});
  assert.equal(fee(10000),30);assert.equal(fee(33644800),100934);
  const lines=bill(2800,12016,33120034,33644800-100934-33120034).k.map(r=>r.k.length?r.k.map(x=>x.t).join('|'):r.t);
  assert.deepEqual(lines,['持有 2,800 股|赚 423,832 🐚|明细','现在全卖 2,800 股 × 12,016|33,644,800','手续费 0.3%|−100,934','本金（每股均价 11,829）|−33,120,034','净赚|+423,832 🐚']);
  for(const coins of [12052,1e5,1e6,34e6]){const n=max(12016,coins);assert.ok(n*12016+fee(n*12016)<=coins);assert.ok((n+1)*12016+fee((n+1)*12016)>coins)}
  assert.match(s,/sellBill\((pos|p)\.n,/);
});
