const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const server = rd('server.js'), shim = rd('app/shim.js'), html = rd('clawd2/index.html');
const fn = s => /function lookHash\(t\) \{[^\n]*\}(?= \/\/|\n)/.exec(s)[0];
test('造型指纹：服务器和客户端是同一个算法', () => {
  const a = eval('(' + fn(server) + ')'), b = eval('(' + fn(shim) + ')');
  for (const t of ['', '{"c":"#fff"}', '\u4000\u4001'.repeat(5000)]) assert.equal(a(t), b(t));
  assert.notEqual(a('ab'), a('ba'));
});
test('只有服务器说支持才省；对不上会重发整张', () => {
  assert.match(shim, /srvSlim = m\.ls === 1; sentLook = '';/); assert.match(shim, /m\.t === 'needLook'/); assert.match(server, /t: 'needLook'/);
});
test('商店：带上已有的指纹，没变的从本机补图', () => {
  assert.match(html, /t:'shopList',canvas2:1,have\}/); assert.match(html, /if\(x\?\.same\)/); assert.match(server, /have\[x\.id\] === x\.hv/);
});
test('卡片里的小贝壳、小锁不会被撑成作品那么大', () => assert.match(html, /button\.card svg\.px,[^{]*\{width:1\.2em;height:1\.2em/));
