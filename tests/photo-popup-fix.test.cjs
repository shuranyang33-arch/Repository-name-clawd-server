const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const desk=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8');
test('photo popup is small card, not fullscreen dim swallowing clicks',()=>{
  assert.doesNotMatch(desk,/\.br-photo\{position:fixed;inset:0/);
  assert.match(desk,/\.br-photo\{position:fixed;left:50%;top:50%;transform:translate\(-50%,-50%\);z-index:60\}/);
  assert.match(desk,/#rangeDraw,\.br-photo/); // hitAt: card clickable, rest passes through
});
test('photo popup closes three ways + auto-close + restores through',()=>{
  assert.doesNotMatch(desk,/class="x"/); // 叉已去掉，只留关掉按钮
  assert.match(desk,/function brPhotoEsc\(e\)\{if\(e\.key==='Escape'\)/);
  assert.match(desk,/function brPhotoOut\(e\)\{if\(!e\.target\.closest\('\.br-photo'\)\)brPhotoClose\(\)\}/);
  assert.match(desk,/brPhotoTimer=setTimeout\(brPhotoClose,30000\)/);
  assert.match(desk,/function brPhotoClose\(\)\{[^}]*dispatchEvent\(new Event\('focus'\)\)/);
});
test('poke finger points toward target incl ring wrap',()=>{
  const m=desk.match(/function brPokeIcon\(fromX,toX\)\{[^}]+\}/);assert.ok(m);
  const BRW=260;const fn=eval(m[0]+';brPokeIcon');
  assert.equal(fn(100,150),'👉');assert.equal(fn(150,100),'👈');
  assert.equal(fn(250,10),'👉');assert.equal(fn(10,250),'👈');
  assert.match(desk,/icons\.poke=brPokeIcon\(fp\.x,tp2\.x\)/);
  assert.match(desk,/brPokeIcon\(BR\.pos\.me\?BR\.pos\.me\.x:pos\.x,pos\.x\)/);
});
