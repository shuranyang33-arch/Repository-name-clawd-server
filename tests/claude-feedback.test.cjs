const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('check update: immediate visible toast and result toast, reentry guard',()=>{
  assert.match(html,/liteChecking/);
  assert.match(html,/toast\(T\('正在看看有没有新版本…'\),4000,true\)/);
  assert.match(html,/toast\(SL\(T\('已经是最新版啦 🦀'\)/);
  assert.match(html,/toast\(T\('现在连不上更新服务器/);
});
test('toast: one window only, no duplicate bubble in pet mode',()=>{
  const fn=html.match(/function toast\(t,ms=2300,big\)\{[^}]*\}/)[0];
  assert.doesNotMatch(fn,/say\(/);
  assert.match(fn,/tall\(ms\+250\)/);
});
test('status: job 0 is work, not beach; popup matches sign',()=>{
  assert.match(html,/const beachTrip=\(\)=>!!OUT&&OUT\.job==null/);
  assert.match(html,/OUT\.job!=null\|\|typeof flwing==='function'&&flwing\(\)\)\{pet\.classList\.remove\('beach'\)/);
  assert.match(html,/if\(o\.kind==='job'\)\{const sp=/);
  assert.match(html,/螃蟹正在打工呢，要叫它回来吗/);
  assert.doesNotMatch(html,/if\(!b\|\|!OUT\|\|OUT\.job\)/);
});
test('shells: total vs pocket labelled',()=>{
  assert.match(html,/你现在有 /);
  assert.match(html,/小钳的零花钱袋里还剩/);
});
const srv=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
test('shop: no IP takedown list, no review, report hide + UGC/official split',()=>{
  assert.doesNotMatch(srv,/SHOP_IP/);assert.doesNotMatch(html,/SHOP_IP/);
  assert.match(srv,/shopHidden/);
  assert.match(srv,/m\.t === 'shopRep'/);assert.match(srv,/rec\.r\.length >= 2/);
  assert.match(srv,/新作品直接上架/);assert.match(srv,/旧队列作品直接上架/);
  assert.doesNotMatch(srv,/SUBQ\.set\(key, \{ n, k, u/);
  assert.match(html,/大家上架的作品/);assert.match(html,/官方小摊/);assert.match(html,/shopReport/);
  assert.match(html,/已经上架商店啦/);assert.doesNotMatch(html,/📮 投稿/);
  assert.match(srv,/作者定价随便多少/);assert.doesNotMatch(srv,/Math\.min\(9999, \(v && v\.p\)/);
  assert.match(html,/askPrice\(L3\('把「'/);assert.match(html,/Infinity\);if\(p==null\)return/);
});
