const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('top bar six tabs incl focus, one row',()=>{
  const tabs=html.match(/<div class="tabs">.*?<\/div>/s)[0];
  assert.deepEqual([...tabs.matchAll(/id="(\w+)"/g)].map(m=>m[1]),['cSolo','tChat','tDress','tHome','tRel','tPomo']);
  assert.match(html,/grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
  for(const n of ['🍅 专注','🍅 Focus','🍅 Fokus','🍅 专注（番茄钟）'])assert.ok(html.includes(n),n);
});
test('beach page: big go button reuses goComb, outing views beach',()=>{
  assert.match(html,/function buildBeachPage/);
  assert.match(html,/🌊 去沙滩赶海/);assert.match(html,/🌊 Go beachcombing/);assert.match(html,/🌊 An den Strand/);
  assert.match(html,/go\.onclick=\(\)=>\{if\(beachTrip\(\)\)\{beachSceneOpen\(\);return\}goComb\(\)\}/);
  assert.match(html,/赶海中 · 查看海滩/);
  assert.match(html,/buildView\('market'\)/);
});
test('castle content moved to my home sub tab, nothing dropped',()=>{
  assert.match(html,/id="solosub"[\s\S]*?id="sChat"[\s\S]*?id="sHome">🏠 小钳的家/);
  assert.match(html,/function buildMyHomePage/);
  for(const f of ["foldBlock('status'","foldBlock('allow'","foldBlock('castle'","foldBlock('out'","foldBlock('bottle'"])assert.ok(html.includes(f),f);
  assert.match(html,/setTab\('myhome'\)/);
  assert.doesNotMatch(html,/\[\['castle',T\('🏰 沙堡'\)\],\['market'/);
});
test('danger zone counts unchanged',()=>{
  for(const[p,n]of[['through',19],['setBounds',2],['fit()',37],['poll',28],['resize',9],['setInterval',50]])
    assert.equal(html.split(p).length-1,n,p);
});
