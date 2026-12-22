const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const core = html.slice(html.indexOf('/*PERS*/'), html.indexOf('function lifeRemember'));

function setup(pkey = 'friendly') {
  const badge = { textContent: '', kids: [], appendChild(k) { this.kids.push(k); } };
  const c = {
    PKEY: pkey, PNAME: '小钳', LIFE: { mem: [] }, hist: [],
    mode: 'pet', tab: 'solo', sleeping: false, idle: 0,
    L3: (...a) => a[0], T: x => x,
    saveLife() { c.savedLife = (c.savedLife || 0) + 1; },
    save() { c.saved = (c.saved || 0) + 1; },
    say(t) { (c.said ||= []).push(t); },
    render() { c.rendered = (c.rendered || 0) + 1; },
    bub: { classList: { add() {}, remove() {} } },
    $: () => badge, badge,
    document: { createElement: () => ({ textContent: '' }) },
    lifeAdvice(t) { c.adviceAsked = t; return '好吧，我去道歉'; },
    lifeReplyReport(id, reply) { c.reportReply = [id, reply]; },
  };
  vm.createContext(c);
  vm.runInContext(core, c);
  return c;
}
const at = (h, m = 0) => new Date(2026, 11, 17, h, m).getTime();

test('random born traits are gone; only the chosen personality drives things', () => {
  assert.ok(!html.includes('hasTr'));
  assert.ok(!html.includes('lifeTraits'));
  assert.ok(!html.includes('const TRS'));
  assert.ok(!html.includes('天生性格：'));
  // the only remaining LIFE.tr reference clears the old save field
  assert.deepEqual(html.match(/LIFE\.tr/g), ['LIFE.tr', 'LIFE.tr']); // 启动清理 + 云存档应用时清理
  assert.match(html, /delete LIFE\.tr;/);
  assert.match(html, /性格：','Personality: ','Persönlichkeit: '\)\+PERS\[PKEY\]\.n/);
});

test('chosen personality drives advice, fights, work-vs-plaza and report count', () => {
  const c = setup();
  const p = {};
  for (const k of ['friendly', 'tsun', 'sharp', 'genki', 'cool', 'dumb', 'poet']) {
    c.PKEY = k; p[k] = c.persAdviceP();
  }
  assert.ok(p.sharp < p.tsun && p.tsun < p.cool && p.cool < p.friendly && p.friendly < p.genki);
  c.PKEY = 'sharp'; assert.ok(c.persFightP() > 0.12);
  c.PKEY = 'friendly'; assert.ok(c.persFightP() < 0.12);
  c.PKEY = 'genki'; assert.ok(c.persJobP() < 0.4); // more plaza
  c.PKEY = 'cool'; assert.ok(c.persJobP() > 0.4); // more work/home
  assert.equal(c.persReportCount(() => 0), 2); // cool: short reports
  c.PKEY = 'genki'; assert.equal(c.persReportCount(() => 0), 3);
  assert.match(html, /Math\.random\(\)<persJobP\(\)/);
  assert.match(html, /r<persFightP\(\)/);
  assert.match(html, /PKEY==='dumb'&&rand\(\)<\.65/); // dumb loves buying food
});

test('proactive DM: writes to hist with quick codes, badge and preview', () => {
  const c = setup();
  assert.equal(c.queueProactive('return', '回来啦，赚了 🐚3', { now: at(10), preview: true }), 'sent');
  assert.equal(c.hist.length, 1);
  const h = c.hist[0];
  assert.equal(h.pro, 1); assert.equal(h.kind, 'return'); assert.equal(h.done, false);
  assert.deepEqual([...h.quick], ['great', 'more', 'rest']);
  assert.equal(c.LIFE.pro.unread, 1);
  assert.equal(c.badge.kids.length, 1); // unread badge on the solo tab
  assert.ok(c.said[0].includes('回来啦')); // bubble is only a preview
  c.proClearUnread();
  assert.equal(c.LIFE.pro.unread, 0);
});

test('proactive budget: max 3/day, 2h gap, queued messages merge', () => {
  const c = setup();
  assert.equal(c.queueProactive('report', '第一条', { now: at(8) }), 'sent');
  assert.equal(c.queueProactive('return', '回来啦', { now: at(9) }), 'queued'); // <2h gap
  assert.equal(c.queueProactive('return', '还带了贝壳', { now: at(9, 30) }), 'queued');
  assert.equal(c.LIFE.pro.q.length, 1); // same kind merged
  assert.ok(c.LIFE.pro.q[0].text.includes('回来啦') && c.LIFE.pro.q[0].text.includes('还带了贝壳'));
  c.idle = 0;
  assert.equal(c.proFlush(at(10, 1)), 'sent');
  assert.equal(c.LIFE.pro.n, 2);
  assert.equal(c.queueProactive('mood', '心情不错', { now: at(12, 2) }), 'sent');
  assert.equal(c.LIFE.pro.n, 3);
  assert.equal(c.queueProactive('spend', '买了奶茶', { now: at(15) }), 'queued'); // daily budget full
  assert.equal(c.hist.filter(h => h.pro).length, 3);
});

test('proactive night rule and sleeping queue; stale miss is dropped', () => {
  const c = setup();
  assert.equal(c.queueProactive('miss', '想你了', { now: at(23, 30), recent: false }), 'queued');
  assert.equal(c.queueProactive('report', '夜里的小事', { now: at(23, 40), recent: true }), 'sent'); // owner just interacted
  const c2 = setup();
  c2.sleeping = true;
  assert.equal(c2.queueProactive('return', '回来啦', { now: at(10) }), 'queued');
  c2.sleeping = false; c2.idle = 0;
  assert.equal(c2.proFlush(at(10, 30)), 'sent');
  const c3 = setup();
  c3.queueProactive('miss', '想你了', { now: at(8), recent: false });
  // force it into the queue, then flush 7h later: expired miss must not be sent
  c3.LIFE.pro.q.push({ kind: 'miss', text: '旧想念', quick: ['chat'], at: at(8), pri: 1 });
  c3.LIFE.pro.last = 0; c3.LIFE.pro.n = 0; c3.idle = 0;
  assert.equal(c3.proFlush(at(15)), false);
  assert.equal(c3.hist.length, 1); // only the first sent miss
});

test('quick reply buttons: codes, done flag, report and apology wiring', () => {
  const c = setup();
  c.queueProactive('report', '今天的小事', { now: at(10), rid: 'r1' });
  const h = c.hist[0];
  c.proQuickClick(h, 'great');
  assert.equal(h.done, true);
  assert.deepEqual(c.reportReply, ['r1', '真棒！']);
  assert.equal(c.hist[1].role, 'user');
  c.proQuickClick(h, 'more'); // already done: no-op
  assert.equal(c.hist.length, 2);
  const c2 = setup();
  c2.queueProactive('friend', '我和阿橘吵架了', { now: at(10) });
  c2.proQuickClick(c2.hist[0], 'sorry');
  assert.ok(c2.adviceAsked.includes('道歉'));
  assert.equal(c2.hist.at(-1).content, '好吧，我去道歉');
  // trilingual labels for every quick code
  const quick = vm.runInContext('PRO_QUICK', c);
  for (const code of Object.keys(quick)) assert.equal(quick[code].length, 3, code);
  assert.match(html, /row\.className='opts'|el\('div','opts'\)/);
});

test('advice has a follow-up: accepted reports back, refused may reconsider next day', () => {
  const c = setup();
  c.LIFE.adv = { t: '去交朋友', at: at(9), st: 'pending' };
  assert.ok(c.adviceFollowup(at(12)).includes('去交朋友'));
  assert.equal(c.LIFE.adv, null);
  c.LIFE.adv = { t: '早点睡', at: at(9), st: 'refused' };
  assert.equal(c.adviceFollowup(at(12)), ''); // same day: still sulking
  const out = c.adviceFollowup(at(9) + 86400000, () => 0); // next day, reconsiders
  assert.ok(out.includes('早点睡'));
  assert.equal(c.LIFE.adv.st, 'pending');
  c.LIFE.adv = '旧存档的字符串建议'; // old save format still works
  assert.ok(c.adviceFollowup(at(12)).includes('旧存档的字符串建议'));
});

test('group random chat is slowed down and tied to a real event; name calls stay', () => {
  assert.equal((html.match(/30\+Math\.random\(\)\*30/g) || []).length, 2);
  assert.ok(!html.includes('(8+Math.random()*12)*60000'));
  assert.ok(!html.includes('(4+Math.random()*6)*60000'));
  assert.match(html, /PLAZALOG\[0\]/);
  assert.match(html, /async function gReply/); // called-by-name replies kept
});

test('cloud slim keeps proactive fields; solo tab works without AI', () => {
  assert.match(html, /pro:h\.pro\?1:undefined,kind:typeof h\.kind==='string'/);
  assert.match(html, /quick:Array\.isArray\(h\.quick\)/);
  assert.match(html, /done:h\.done\?true:undefined/);
  assert.ok(!html.includes('html.noai #cSolo'));
  assert.ok(!html.includes("if(t==='solo'&&room&&noAI())"));
});

test('danger zone untouched', () => {
  const count = re => (html.match(re) || []).length;
  assert.equal(count(/fit\(/g), 41);
  assert.equal(count(/setBounds/g), 2);
  assert.equal(count(/through/g), 19);
  assert.equal(count(/poll\(/g), 5);
  assert.equal(count(/setInterval/g), 52);
  assert.equal(count(/unhandledrejection/g), 0);
});
