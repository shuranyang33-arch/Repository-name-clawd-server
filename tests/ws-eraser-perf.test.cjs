const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('eraser sizes and whole-block erase exist, trilingual, persisted',()=>{
  assert.match(src,/wsEraseSize=store\.get\('clawd-wserase',1\)/);
  assert.match(src,/\[9,'9×9'\],\['block',L3\('整块擦'/);
  assert.match(src,/fillAt\(p\.x,p\.y,'\.'\)/);
  assert.match(src,/eraseRow\.hidden=wsTool!=='eraser'/);
  assert.match(src,/\.ws-erase-row\[hidden\]/);
});
test('brush sizes exist, trilingual, persisted, symmetric per cell',()=>{
  assert.match(src,/wsBrushSize=store\.get\('clawd-wsbrush',1\)/);
  assert.match(src,/\[\[1,'1'\],\[2,'2×2'\],\[3,'3×3'\],\[5,'5×5'\],\[9,'9×9'\]\]/);
  assert.match(src,/L3\('笔大小','Brush size','Pinselgröße'\)/);
  assert.match(src,/store\.set\('clawd-wsbrush',v\)/);
  assert.match(src,/brushRow\.hidden=wsTool!=='brush'/);
  assert.match(src,/Math\.max\(1,\+wsBrushSize\|\|1\)/);
  assert.match(src,/const mx=fw-1-px;if\(mx!==px\)wsSetPixel/);
  assert.match(src,/tools\.append\(toolRow,brushRow,eraseRow/);
});
test('workshop perf: encode once, preview cached+throttled, rect cached, RO dedup',()=>{
  assert.match(src,/const outs=\(frames\.length>1/);
  assert.doesNotMatch(src,/F\.forEach\(f=>out\(f\)/);
  assert.match(src,/s\._wsHtml!==html/);
  assert.match(src,/80-\(Date\.now\(\)-previewAt\)/);
  assert.match(src,/metrics=refresh=>\{if\(refresh\|\|!rectCache\)/);
  assert.match(src,/if\(fitViewport\(\)\)render\(\)/);
});
test('wsFrameOut sparse output unchanged',()=>{
  const start=src.indexOf('function wsFrameOut'),end=src.indexOf('function wsEncode',start);
  const code=src.slice(start,end);const fn=new Function(code+';return wsFrameOut')();
  const m=new Map([['0,0','R'],['2,1','B'],['9,9','R'],['-1,0','R']]);
  assert.equal(fn(m,{w:3,h:2}),'R....B');
  assert.equal(fn(new Map(),{w:2,h:2}),'....');
});
