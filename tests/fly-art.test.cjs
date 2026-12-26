const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const line = re => { const m = re.exec(src); assert.ok(m, String(re)); return m[0]; };

// 自己画的飞行器：只取这一段纯函数和它要用的画板格式函数来测
const api = eval('(()=>{' + [
  'const T=x=>x,L3=x=>x;',
  line(/^const PAL=\{.*$/m), line(/^const CUS=.*$/m), 
  src.slice(src.indexOf('const UOK='), src.indexOf('\n', src.indexOf('const UOK='))), line(/^const cxDim=.*$/m),
  line(/^const rects=[\s\S]*?\n(?=\S)/m),
  line(/^const PIX=.*$/m), line(/^const FLY_ART=\{[\s\S]*?\};/m), line(/\/\*FLYMY\*\/[\s\S]*?\/\*\/FLYMY\*\//),
].join('\n') + ';const FLY_KINDS=Object.keys(FLY_ART);return{UOK,FLYKS,CXK,ARTK,flyDefU,flyFrames,flySize,flySeat,FLY_KINDS,FLY_ART,cxFr}})()');

test('自带的三架能转成画板格式，大小不变', () => {
  for (const k of api.FLY_KINDS) {
    const u = api.flyDefU(k), F = api.flyFrames(u), rows = api.FLY_ART[k];
    assert.ok(api.UOK.test(u), k);
    assert.ok(rows[0].length - F.w <= 1 && rows.length === F.h, k);
    assert.ok(Math.abs(api.flySize(k, 100, F.w, F.h) - 100) < 5, k);
  }
});
test('动画：几帧共用一个外框', () => {
  const g = i => { const a = Array(480).fill('.'); a[i] = 'R'; return a.join(''); };
  const F = api.flyFrames(g(0) + '^' + g(479));
  assert.equal(F.svg.length, 2); assert.equal(F.w, 24); assert.equal(F.h, 20);
  const box = s => /viewBox="([^"]+)"/.exec(s)[1]; assert.equal(box(F.svg[0]), box(F.svg[1]));
});
test('又高又细、特别小的也不会离谱', () => {
  for (const [w, h] of [[1, 20], [24, 1], [1, 1], [48, 40]]) { const W = api.flySize('plane', 100, w, h); assert.ok(W > 0 && W <= 140 && W * h / w <= 111, [w, h, W].join()); }
});
const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8'), mobile = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
test('飞机 / 火箭 / 云朵是正式作品：能穿、能同步、服务器收', () => {
  for (const k of api.FLYKS) { assert.ok(api.CXK.includes(k) && api.ARTK.includes(k)); assert.ok(/const SEA_K = new Set\(([^)]*)\)/.exec(server)[1].includes("'" + k + "'")); assert.ok(/CXK=\[([^\]]*)\]/.exec(mobile)[1].includes("'" + k + "'"), '手机页也要认，不然改装扮会把飞行器弄丢'); }
});
test('飞行器不画在身上：身高、宽度、呆毛、表情都不算它；脱装扮时保留', () => {
  for (const n of ['cxHigh0', 'cxWide0', 'ownFace']) assert.match(new RegExp('function ' + n + '\\([^\\n]*').exec(src)[0], /FLYKS\.includes\(k\)/, n);
  assert.match(/const topped=[^\n]*/.exec(src)[0], /FLYKS/); assert.match(/function stripOutfits[^\n]*/.exec(src)[0], /FLYKS/);
});
test('被扔的是谁就坐谁的', () => assert.match(src, /look=cleanLook\(me\?LOOK:\(frNow\(el\)\|\|el\._p\)\?\.presence\?\.look\)/));
test('坐在中间机身上，尾翼多高都不影响', () => {
  const mk = tail => { const g = Array(480).fill('.'); for (let x = 2; x < 22; x++) g[12 * 24 + x] = 'R'; for (let y = tail; y < 12; y++) g[y * 24 + 2] = 'B'; return g.join(''); };
  assert.equal(api.flySeat(mk(12)), 0); assert.equal(api.flySeat(mk(8)), 4); assert.equal(api.flySeat(mk(2)), 10);
});
