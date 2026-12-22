const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
test('mobile brush and eraser sizes exist, trilingual, persisted',()=>{
  assert.match(src,/crBrushSize=ls\.get\('wsbrush',1\)/);
  assert.match(src,/crEraseSize=ls\.get\('wserase',1\)/);
  assert.match(src,/\[\[1,'1'\],\[2,'2×2'\],\[3,'3×3'\],\[5,'5×5'\],\[9,'9×9'\]\]/);
  assert.match(src,/\['block',L3\('整块擦','Whole block','Ganzen Block'\)/);
  assert.match(src,/L3\('笔大小','Brush size','Pinselgröße'\)/);
  assert.match(src,/L3\('橡皮大小','Eraser size','Radierergröße'\)/);
  assert.match(src,/crBrushRow'\)\.hidden=crTool!=='brush'/);
  assert.match(src,/crEraseRow'\)\.hidden=crTool!=='eraser'/);
  assert.match(src,/crFill\(x,y,null\)/);
});
test('mobile canvas perf: rect cached, draw rAF-coalesced, flushed on stop',()=>{
  assert.match(src,/const crCell=\(e,refresh\)=>\{if\(refresh\|\|!crRect\)/);
  assert.match(src,/const f=crCell\(e,true\)/);
  assert.match(src,/function crDrawSoon\(\)\{if\(crDrawReq\)return;crDrawReq=requestAnimationFrame/);
  assert.match(src,/if\(changed\)crDrawSoon\(\)/);
  assert.match(src,/cancelAnimationFrame\(crDrawReq\);crDrawReq=0;crDraw\(\)/);
  assert.match(src,/cmap=new Map\(colors\.map/);
});
