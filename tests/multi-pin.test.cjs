const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const rd=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8'),get=s=>s.match(/const pinsOf=[\s\S]*?const pinLabel=[^\n]*/)[0],d=get(rd('clawd2/index.html'));
const C=vm.runInNewContext("const LIFE_STOCKS=['kelp','coral','pearl','mail','xq'].map(x=>[x]);"+d+';({pinsOf,pinToggle,pinRank,pinLabel})',{});
const L=x=>JSON.parse(JSON.stringify(x));
test('several stocks can be pinned, in click order, and unpinned again',()=>{
  assert.equal(get(rd('mobile.html')),d);
  const m={pin:'kelp'};assert.deepEqual(L(C.pinsOf(m)),['kelp']); // 旧存档
  C.pinToggle(m,'xq');C.pinToggle(m,'coral');assert.deepEqual(L(m.pins),['kelp','xq','coral']);assert.equal(m.pin,'kelp');
  const p=C.pinsOf(m);assert.deepEqual(['coral','kelp','pearl','mail','xq'].sort((a,b)=>C.pinRank(p,a)-C.pinRank(p,b)),['kelp','xq','coral','pearl','mail']);assert.equal(C.pinLabel(p,'coral'),'📌3');
  C.pinToggle(m,'kelp');assert.deepEqual(L(m.pins),['xq','coral']);assert.equal(m.pin,'xq');
  m.pin='mail';assert.deepEqual(L(C.pinsOf(m)),['mail','xq','coral']); // 没更新的手机改了置顶
  for(const x of ['mail','xq','coral'])C.pinToggle(m,x);assert.deepEqual(L(C.pinsOf(m)),[]);assert.equal(m.pin,'xq');
  assert.deepEqual(L(C.pinsOf({pin:'xq',pins:['nope','kelp','kelp']})),['xq','kelp'])});
test('each stock folds on its own: remembered, defaults, arrow, and a held stock still shows its profit',()=>{
  const g=s=>s.match(/const stkFolds=[\s\S]*?JSON\.stringify\(\{\.\.\.stkFolds\(\),\[id\]:open\}\)\)\}catch\(e\)\{\}\}\}/)[0],code=g(rd('clawd2/index.html'));assert.equal(g(rd('mobile.html')),code);
  const mem={},ls={getItem:k=>mem[k]??null,setItem:(k,v)=>{mem[k]=v}},el=(t,c,x)=>({className:c||'',textContent:x||'',kids:[],appendChild(k){this.kids.push(k)}});
  const S=vm.runInNewContext(code+';({stkFold,stkIsOpen})',{localStorage:ls,el,L3:a=>a});
  const mk=(id,def,held)=>{const c=el('s','market-stock up'),h=el(),b=el();S.stkFold(c,h,b,id,def,held);return{c,h,b}};
  const a=mk('kelp',true,'持有 5 股');assert.equal(a.b.hidden,false);a.h.onclick();assert.equal(a.b.hidden,true);assert.match(a.c.className,/market-stock up folded/);assert.equal(a.h.kids[1].textContent,'持有 5 股');
  assert.equal(mk('kelp',true).b.hidden,true);assert.equal(mk('xq',false).b.hidden,true);assert.equal(mk('mail',true).b.hidden,false);
  mk('kelp',true).h.onclick();assert.equal(S.stkIsOpen('kelp',false),true)});
