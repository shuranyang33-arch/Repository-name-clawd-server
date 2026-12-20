const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const desk=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8');
test('actors spread apart in a cluster, stable slots, names offset',()=>{
  assert.match(desk,/BR\.spread/);
  assert.match(desk,/同一簇人排队站开/);
  assert.match(desk,/\(i-\(grp\.length-1\)\/2\)\*76\*s/);
  assert.match(desk,/--nx/);
  assert.match(desk,/只改显示位置，不改真实坐标/);
});
test('say bubble only one at a time, no tag stack',()=>{
  assert.match(desk,/台词气泡一次只露一个/);
  assert.match(desk,/BR\.sayKey/);
  assert.doesNotMatch(desk,/<span class="brtag">/);
});
test('carried actor offset and on top, me above others',()=>{
  assert.match(desk,/\.bactor\.carried\{margin-bottom:calc\(56px\*var\(--brs,1\)\);z-index:44!important\}/);
  assert.match(desk,/k==='me'\?6:0/);
});
test('beach box prettier: radius, soft shadow, head gradient, button hover',()=>{
  assert.match(desk,/#beachscene\{[^}]*border-radius:24px/);
  assert.match(desk,/\.br-head\{[^}]*linear-gradient/);
  assert.match(desk,/\.br-head button:hover/);
  assert.match(desk,/\.br-acts button:hover/);
});

test('small box scales scene down instead of clipping actors',()=>{
  assert.match(desk,/const brScale=\(sw,sh\)=>Math\.max\(\.5,Math\.min\(1,sh\/320,sw\/360\)\)/);
  assert.match(desk,/setProperty\('--brs'/);
  assert.match(desk,/width:calc\(var\(--aw,60px\)\*var\(--brs,1\)\)/);
  assert.match(desk,/font-size:max\(9\.5px,calc\(11px\*var\(--brs,1\)\)\)/);
  assert.match(desk,/bottom:calc\(var\(--by,0%\)\*var\(--brs,1\)\)/);
  assert.match(desk,/BR_YK\*\(BR\.scale\|\|1\)\*r\.height/);
  assert.match(desk,/小框时画面整体缩小装进框/);
});
