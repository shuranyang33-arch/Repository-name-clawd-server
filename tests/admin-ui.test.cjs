const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const style = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
const markup = html.slice(0, html.indexOf('<script>'));

// Every block title that existed before the regrouping, with the group it now lives in.
const GROUPS = [
  ['grp-data', '看数据', ['统计', '每天来多少人', '大家在玩什么', '股票走势', '海鲜小报']],
  ['grp-users', '用户', ['现在在线', '好几天没来', '谁最富', '所有用户']],
  ['grp-review', '商店作品', ['已上架（大家都有）']],
  ['grp-manage', '管内容', ['被举报的 AI 回复', '海里的漂流瓶', '已下架', '送出的贝壳', '官方兑换码']],
  ['grp-ops', '服务器', ['全服公告', '功能开关', '出错提醒', '运行状态', '日志', '大家用的版本', '数据表', '收到的消息']]
];

test('five groups with top anchor nav, in order, no original block title lost', () => {
  let last = -1;
  for (const [id, name, titles] of GROUPS) {
    assert.ok(markup.includes(`<a href="#${id}">${name}</a>`), `nav anchor ${name}`);
    const at = markup.indexOf(`<section class="group" id="${id}">`);
    assert.ok(at > last, `group ${name} present and in order`);
    last = at;
    assert.ok(markup.includes(`<h2>${name}</h2>`), `group heading ${name}`);
    const end = markup.indexOf('</section>', at);
    const slice = markup.slice(at, end);
    for (const title of titles) {
      assert.ok(slice.includes('<h3>' + title), `${title} inside ${name}`);
      assert.equal(markup.split('<h3>' + title).length - 1, 1, `${title} exactly once`);
    }
  }
  // nav sits above the first group
  assert.ok(markup.indexOf('class="gnav"') < markup.indexOf('id="grp-data"'));
});

test('long blocks fold flat: 24 details, 11 open, counts stay in summaries', () => {
  const opens = [...markup.matchAll(/<details\b[^>]*>/g)].map(m => m[0]);
  assert.equal(opens.length, 24);
  assert.equal(opens.filter(t => /\bopen\b/.test(t)).length, 11);
  assert.match(markup, /<details class="block" open>\s*<summary><h3>统计<\/h3><\/summary>/);
  // no nested details (no 套娃)
  let depth = 0, max = 0;
  for (const m of markup.matchAll(/<\/?details\b[^>]*>/g)) {
    depth += m[0].startsWith('</') ? -1 : 1;
    max = Math.max(max, depth);
  }
  assert.equal(max, 1);
  assert.equal(depth, 0);
  // every count span the script fills is inside a summary, visible while folded
  for (const id of ['ocnt', 'ucnt', 'pcnt', 'fbcnt', 'arcnt', 'cnt', 'bcnt', 'gcnt', 'stkcnt', 'newscnt'])
    assert.match(markup, new RegExp(`<summary><h3>[^<]*<span(?: class="m")? id="${id}"`), id);
});

test('forced light cream theme, no dark mode; orange #d97757 unified; 14px card radius', () => {
  // Shuran: 后台不要黑夜版，只要白的 — never follow system dark
  assert.doesNotMatch(style, /prefers-color-scheme:dark/);
  assert.doesNotMatch(style, /color-scheme:dark/);
  assert.match(style, /color-scheme:light only/);
  assert.ok(markup.includes('<meta name="color-scheme" content="light">'));
  // light chart colors: 红涨绿跌 on cream canvas
  for (const v of ['--bg:#fbf3ec', '--card:#fffaf5', '--panel:#fffdf9', '--ink:#3b2a22',
    '--canvas-bg:#f6ece2', '--up:#c74350', '--down:#238361'])
    assert.ok(style.includes(v), v);
  assert.match(style, /\.sk canvas\{[^}]*background:var\(--canvas-bg\)/);
  // the one orange, defined once and nowhere else in the stylesheet
  assert.equal((style.match(/--acc:#d97757/g) || []).length, 1);
  assert.equal((style.match(/#d97757/g) || []).length, 1);
  // no hardcoded hex colors outside the :root variable block
  const rest = style.replace(/:root\{[^}]*\}/g, '');
  assert.doesNotMatch(rest, /#[0-9a-f]{3,8}\b/i);
  for (const sel of ['.block', '.c', '.gc', '.st', '.ol', '.hint', '#login', '#toast'])
    assert.match(style, new RegExp('\\' + sel.replace('#', '#') + '\\{[^}]*border-radius:14px'), sel);
});

test('backend wiring untouched: ids, api call, auth key, actions all still present', () => {
  for (const id of ['login', 'pw', 'go', 'msg', 'app', 'stat', 'sort', 'q', 're', 'out',
    'sts', 'dash', 'stk', 'stkcnt', 'news', 'newscnt', 'live', 'liveT', 'auto', 'onl', 'ocnt', 'usd', 'usl', 'ucnt', 'shop', 'pcnt',
    'airep', 'arcnt', 'sea', 'cnt', 'ban', 'bcnt',
    'gcnt', 'gcf', 'gc_code', 'gc_c', 'gc_max', 'gc_days', 'gc_note', 'gc_go', 'gcl'])
    assert.equal((markup.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, id);
  assert.ok(html.includes("fetch('/admin/api'"));
  assert.ok(html.includes("'x-admin-key':KEY"));
  assert.ok(html.includes("sessionStorage.getItem('clawd-admin')")); // internal key only
  for (const act of ['price', 'off', 'del', 'purge', 'restore', 'gcDel', 'gcAdd', 'aiRepDel', 'ign', 'unign'])
    assert.ok(html.includes(`act:'${act}'`) || html.includes(`'${act}'`), act);
  assert.doesNotMatch(markup, /clawd/i); // nothing user-visible
});
