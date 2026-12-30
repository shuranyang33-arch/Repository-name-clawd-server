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
// 江月 2026-12-30：盈亏比自己算的少 153 万，不知道是大单手续费。卡片要写明费率和扣了多少
for(const f of ['clawd2/index.html','mobile.html'])test(f+': card spells out the sell-all fee',()=>{
  const s=fs.readFileSync(path.join(__dirname,'..',f),'utf8'),m=f==='mobile.html';
  const code=s.match(m?/if\(p\.n&&r\.price\)\{const fee=.*feenote.*\}/:/if\(pos\.n&&price\)\{const fee=.*feenote.*\}/)[0];
  const run=(n,price)=>{const out=[],box={appendChild:x=>out.push(x)};
    vm.runInNewContext(s.match(/const TRADE_FEE=[^;]*;/)[0]+s.match(/const tradeFee=[^;]*;/)[0]+code,{Math,L3:a=>a,el:(t,c,x)=>x,sbody:box,c:box,price,pos:{n},p:{n},r:{price}});return out};
  assert.deepEqual(run(2800,12692),['全卖手续费 1.0%，盈亏已扣 355376 🐚']);
  assert.deepEqual(run(3,12692),['全卖手续费 0.3%，盈亏已扣 114 🐚']);
  assert.deepEqual(run(0,12692),[]);assert.deepEqual(run(5,0),[]);
});
