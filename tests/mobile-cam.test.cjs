// 带小钳拍照（2027-01-01 舒然）
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const m = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
const cam = m.slice(m.indexOf('const urlFile='), m.indexOf('/* ---- 海滩合影：'));
test('出门里有拍照；照片只存本机，不上传', () => {
  assert.match(m, /\['cam',L3\('拍照'/); assert.ok(cam.length > 1000); assert.match(cam, /dbKV\('cams'/); assert.doesNotMatch(cam, /\breq\(|\bfetch\(|emit\(/);
});
test('关掉、拍完、切到后台都会关相机', () => {
  assert.match(cam, /const close=\(\)=>\{if\(gone\)return;gone=true;CAM=0;seq\+\+;stop\(\)/); assert.match(cam, /still=true;seq\+\+;stop\(\)/); assert.match(cam, /document\.hidden\?\(seq\+\+,stop\(\)\)/);
  assert.match(cam, /if\(gone\|\|n!==seq\|\|still\)\{x\.getTracks\(\)/);
});
test('保存图片不用 fetch 读 data 网址（页面安全规则会挡）', () => {
  assert.doesNotMatch(m, /await fetch\(url\)\)\.blob/);
  const ctx = vm.createContext({ atob, Uint8Array, File }); vm.runInContext(cam.slice(0, cam.indexOf('async function shareFile')) + ';this.f=urlFile', ctx);
  const f = ctx.f('data:image/png;base64,AAEC', 'a.png'); assert.equal(f.size, 3); assert.equal(f.type, 'image/png');
});
