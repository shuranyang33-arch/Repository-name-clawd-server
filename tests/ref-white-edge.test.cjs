const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// 上传底稿一键上色白边：边缘格以前把主体色和白底整格平均，混出浅粉/浅蓝一圈。
// 现在只算主体像素占比：占比不够留空，够了用主体色本身（不混白）。
function load(file, sampleName) {
  const html = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const a = html.indexOf('function ' + sampleName);
  const b = html.indexOf('\n', html.indexOf('return{v:[mix(0),mix(1),mix(2)],white:null}}', a));
  assert.ok(a > 0 && b > a, file + ' sample code found');
  return html.slice(a, b);
}
// 合成一格源像素：subj 个红色主体像素 + white 个白底像素（10x10）
function pixels(subj, white) {
  const d = new Uint8ClampedArray(10 * 10 * 4);
  for (let i = 0; i < 100; i++) {
    const o = i * 4;
    if (i < subj) { d[o] = 255; d[o + 1] = 0; d[o + 2] = 0; d[o + 3] = 255; }
    else if (i < subj + white) { d[o] = 255; d[o + 1] = 255; d[o + 2] = 255; d[o + 3] = 255; }
    else d[o + 3] = 0;
  }
  return { data: d };
}
function desktop(subj, white) {
  const ctx = vm.createContext({
    wsRefFit: () => ({ sx: 1, sy: 1, dx: 0, dy: 0 }),
    wsRefImg: { w: 10, h: 10, cv: { getContext: () => ({ getImageData: () => pixels(subj, white) }) } },
  });
  vm.runInContext(load('clawd2/index.html', 'wsRefSample'), ctx);
  return vm.runInContext('refCellPick(wsRefSample(0,0,1,1),true)', ctx);
}
function mobile(subj, white) {
  const ctx = vm.createContext({
    crRefFit: () => ({ s: 1, dx: 0, dy: 0 }),
    crRef: { w: 10, h: 10, cv: { getContext: () => ({ getImageData: () => pixels(subj, white) }) } },
  });
  vm.runInContext(load('mobile.html', 'crRefSample'), ctx);
  return vm.runInContext('refCellPick(crRefSample(0,0),true)', ctx);
}
for (const [name, fn] of [['desktop', desktop], ['mobile', mobile]]) {
  test(name + ': 边缘格主体太少留空，不填浅色白边', () => {
    const r = fn(20, 80); // 20% 红 + 80% 白：以前平均成浅粉填上
    assert.equal(r.v, null);
    assert.ok(r.white, '白占比高，记为白');
  });
  test(name + ': 边缘格主体够多用主体色本身，不混白', () => {
    const r = fn(60, 40);
    assert.equal(JSON.stringify(r.v), '[255,0,0]', '纯红，不是粉红');
  });
  test(name + ': 纯白格记为白，内层白保留逻辑能用', () => {
    const r = fn(0, 100);
    assert.equal(r.v, null);
    assert.equal(JSON.stringify(r.white), '[255,255,255]');
  });
}
test('白色不当背景时，白主体照样填', () => {
  const ctx = vm.createContext({});
  vm.runInContext(load('mobile.html', 'crRefSample').slice(load('mobile.html', 'crRefSample').indexOf('function refCellPick')), ctx);
  const r = vm.runInContext('refCellPick({v:null,cov:0,white:[250,250,250],wcov:1},false)', ctx);
  assert.equal(JSON.stringify(r.v), '[250,250,250]');
});
