// 换装、喂它时面板不挡住角色（2027-01-01 舒然）
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const m = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
test('换装和喂它打开时沙滩往上挪，关上一定挪回来', () => {
  assert.match(m, /if\(ks\[0\]==='ward'\|\|ks\[0\]==='feed'\)\{.*seaLift\(d\)\}/); assert.match(m, /dockUp=null;seaLift\(\);/); assert.match(m, /dockFin=null;seaLift\(\);/);
});
test('试衣服时它站着不乱走', () => { assert.match(m, /function roTick\(now=Date\.now\(\)\)\{if\(LIFT\)return;/); assert.match(m, /if\(d<8\|\|LIFT\|\|roStill\(\)\)return/); });
