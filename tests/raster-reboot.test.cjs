const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
test('精细小人走一张图，画不出来就退回小方块', () => {
  assert.match(src, /list\.length>=RASTER_MIN\)\{const im=raster\(list\);if\(im\)return im\}/);
  assert.match(src, /catch\(e\)\{return''\}\}?\n  if\(RASTER\.size>=400\)/);
});
test('换帧不闪：新图加载好了才换掉旧的', () => assert.match(src, /addEventListener\('load',\(\)=>\{if\(--left<=0\)ok\(\)\}/));
test('脚的位置：图上也带着，飞行器还能对准', () => { assert.match(src, /data-foot="'\+foot/); assert.match(src, /g image\[data-foot\]/); });
test('一键重启：面板右上角、右键菜单、找功能都有，先存草稿', () => {
  assert.match(src, /id="rebootb"/); assert.ok((src.match(/click:\(\)=>reboot\(\)/g) || []).length >= 2); assert.match(src, /\{k:'reboot',/);
  assert.match(/async function reboot\(\)\{[\s\S]*?location\.reload/.exec(src)[0], /wsDraftTick\(\)/);
});

test('重启会先查新版本，一次就换上；连不上最多等 12 秒照常重启', () => {
  const h = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'clawd2/index.html'), 'utf8'), b = h.slice(h.indexOf('async function reboot('), h.indexOf("location.reload(),250)"));
  assert.match(b, /invoke\('checkUpdate'\)/); assert.match(b, /r\(null\),12000/); assert.match(b, /r\?\.st==='ready'\)updPend='page'/); assert.ok(b.indexOf("'checkUpdate'") < b.indexOf("'applyUpdate'"));
});
