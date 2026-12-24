const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('top bar five tabs incl focus, one row',()=>{
  const tabs=html.match(/<div class="tabs">.*?<\/div>/s)[0];
  assert.deepEqual([...tabs.matchAll(/id="(\w+)"/g)].map(m=>m[1]),['cSolo','tDress','tHome','tRel','tPomo']);
  assert.match(html,/grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
  for(const n of ['🍅 专注','🍅 Focus','🍅 Fokus','🍅 专注（番茄钟）'])assert.ok(html.includes(n),n);
});
test('beach page: big go button reuses goComb, outing views beach',()=>{
  assert.match(html,/function buildBeachPage/);
  assert.match(html,/🌊 去沙滩赶海/);assert.match(html,/🌊 Go beachcombing/);assert.match(html,/🌊 An den Strand/);
  assert.match(html,/go\.onclick=\(\)=>goComb\(\);/);
  assert.match(html,/赶海中 · 查看海滩/);
  assert.match(html,/buildView\('market'\)/);
});
test('castle content moved to my home sub tab, nothing dropped',()=>{
  assert.match(html,/\['castle',T\('🏰 沙堡'\)\]/);
  assert.match(html,/function buildMyHomePage/);
  for(const f of ["foldBlock('status'","'allow',L3","'castle',T","'out',L3","'bottle',T"])assert.ok(html.includes(f),f);
  assert.match(html,/store\.set\('clawd-beachview','castle'\)/);
  assert.doesNotMatch(html,/\[\['castle',T\('🏰 沙堡'\)\],\['market'/);
});
test('danger zone counts unchanged',()=>{
  for(const[p,n]of[['through',20],['setBounds',2],['fit()',45],['poll',37],['resize',12],['setInterval',52]])
    assert.equal(html.split(p).length-1,n,p);
});
