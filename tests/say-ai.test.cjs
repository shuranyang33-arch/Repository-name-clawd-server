const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('L3 defined before top-level reminder lines (no TDZ page abort)',()=>{
  const def=src.indexOf('const L3='),use=src.indexOf('const REM_LINES=');
  assert.ok(def>0&&use>0&&def<use);assert.equal(src.split('const L3=').length-1,1);
});
test('common lines use local batch pool, never realtime per sentence',()=>{
  assert.match(src,/clawd-line-pool/);assert.match(src,/一次写 8 句/);assert.match(src,/st\.n>=6/);
  assert.match(src,/const pooled=linePoolPick\(cat\);if\(pooled\)t=pooled/);
  assert.doesNotMatch(src,/sayAiRewrite/);
  // 摸它只有动作，不弹对话框
  const love=src.slice(src.indexOf('function love(n=1,talk)'),src.indexOf('draw();',src.indexOf('function love(n=1,talk)')));
  assert.doesNotMatch(love,/petSay|cat:'poke'/);
});
test('fallback: template first, special realtime 2s timeout',()=>{
  assert.match(src,/opt\?\.ai&&!opt\?\.raw&&sayAiOK\(t\)\)sayAiSpecial\(t,seq\)/);
  assert.match(src,/setTimeout\(j,2000\)/);
  const sayBody=src.slice(src.indexOf('function say(t'));assert.ok(sayBody.indexOf('bub.textContent=t')<sayBody.indexOf('sayAiSpecial(t,seq)'),'template before AI');
});
test('bubble hides status cloud',()=>{
  assert.match(src,/\.wrap\.bubbling #petst\{opacity:0!important;visibility:hidden/);
  assert.match(src,/wrap\.classList\.add\('bubbling'\)/);
  assert.match(src,/wrap\.classList\.remove\('bubbling'\)/);
});
test('reminder content verbatim on paper, AI never touches it',()=>{
  assert.doesNotMatch(src,/remAiSay/);
  assert.match(src,/say\(remTemplate\(\),9000,\{cat:'remind'\}\)/);
  assert.match(src,/txt\.textContent='📝 '\+\(r\.text/);
  assert.match(src,/不要说事项内容、不要说时间/);
});
test('already-AI lines are not rewritten twice',()=>{
  assert.match(src,/say\('🍅 '\+line,4200,\{raw:true\}\)/);
});
