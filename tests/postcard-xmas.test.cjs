const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const desk=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8');

test('xmas window is Dec 20-26 and toggle defaults on',()=>{
  const m=desk.match(/function xmasOn\(d\)\{[^}]+\}/);assert.ok(m);
  let XMAS=true;const xmasOn=eval('(()=>{'+m[0]+';return xmasOn})()');
  assert.equal(xmasOn(new Date(2026,11,19)),false);
  assert.equal(xmasOn(new Date(2026,11,20)),true);
  assert.equal(xmasOn(new Date(2026,11,25)),true);
  assert.equal(xmasOn(new Date(2026,11,26)),true);
  assert.equal(xmasOn(new Date(2026,11,27)),false);
  assert.equal(xmasOn(new Date(2026,0,25)),false);
  XMAS=false;assert.equal(xmasOn(new Date(2026,11,25)),false);
  assert.match(desk,/let XMAS=store\.get\('clawd-xmas',true\)!==false/);
});
test('super santa hat is a free wardrobe gift, never auto-worn',()=>{
  assert.match(desk,/supersanta:\[T\('超级圣诞帽'\)/);
  assert.match(desk,/"超级圣诞帽":"Super Santa hat"/);
  assert.match(desk,/"超级圣诞帽":"Super-Nikolausmütze"/);
  assert.doesNotMatch(desk,/xmasOn\(\)\?HATS\.santa/);
  assert.doesNotMatch(desk,/\{h:'santa'\}/);
  assert.match(desk,/brDrawLook\(x,LOOK,320,532,11\)/);
  assert.doesNotMatch(desk,/LOOK\.h='santa'/);
  const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
  assert.match(mob,/supersanta:\(\)=>grid/);
  assert.match(desk,/🎄 圣诞彩灯/);
  assert.match(desk,/Christmas lights/);
  assert.match(desk,/Weihnachtslichter/);
});
test('castle gets xmas lights, no fireworks anywhere in new code',()=>{
  assert.match(desk,/typeof xmasOn==='function'&&xmasOn\(\)\)\{const xc=/);
  const seg=desk.slice(desk.indexOf('圣诞活动：'),desk.indexOf('圣诞活动：')+400);
  assert.doesNotMatch(seg,/烟花|firework/i);
});
test('postcard reuses photo popup (hitAt/Esc/outside/60s) and prints domain',()=>{
  assert.match(desk,/function postcardMake\(\)/);
  assert.match(desk,/xiaoqian\.app',320,736/);
  assert.match(desk,/brPhotoShow\(img,\{pn:PNAME\},\{alt:/);
  assert.match(desk,/file:'xiaoqian-postcard\.jpg'/);
  assert.match(desk,/📮 生成今日明信片/);
  assert.match(desk,/Make today’s postcard/);
  assert.match(desk,/Postkarte von heute/);
  assert.match(desk,/function postcardLine\(\)/);
});
test('danger zone counts unchanged',()=>{
  const count=re=>(desk.match(re)||[]).length;
  assert.equal(count(/through/g),20);
  assert.equal(count(/setBounds/g),2);
  assert.equal(count(/fit\(\)/g),45);
  assert.equal(count(/poll/g),37);
  assert.equal(count(/resize/g),12);
  assert.equal(count(/setInterval/g),52);
});
test('update gift popup: once only, 666 shells on claim, safe popup',()=>{
  assert.match(desk,/clawd-gift-xmas2026/);
  assert.match(desk,/HM\.giftXmas2026=1/);
  assert.match(desk,/HM\.coins\+=666;saveHome\(\)/);
  assert.match(desk,/function giftClaim\(\)\{if\(giftSeen\(\)\)/);
  assert.match(desk,/className='br-photo gift'/);
  assert.match(desk,/giftTimer=setTimeout\(giftDismiss,60000\)/);
  assert.match(desk,/addEventListener\('keydown',giftEsc,true\)/);
  assert.match(desk,/addEventListener\('pointerdown',giftOut,true\)/);
  assert.match(desk,/setTimeout\(giftShow,3000\)/);
  assert.match(desk,/圣诞礼物到啦/);
  assert.match(desk,/A Christmas gift for you/);
  assert.match(desk,/Ein Weihnachtsgeschenk für dich/);
  assert.match(desk,/超级圣诞帽在「装扮 → 衣柜」里戴/);
});
