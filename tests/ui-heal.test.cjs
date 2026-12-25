const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(html.slice(html.indexOf('/*HEAL*/'), html.indexOf('/*/HEAL*/')), ctx);
const { healActions } = ctx;
const T0 = 1700000000000;
const base = { hdrag: false, hdragT: 0, d: false, dT: 0, dragOS: false, dragOST: 0, polling: false, pollT: 0, asking: false, askT: 0, askOn: false, askBtns: 0 };

test('healthy state needs no healing; normal drag/ask in progress is left alone', () => {
  assert.deepEqual([...healActions(base, T0)], []);
  assert.deepEqual([...healActions(null, T0)], []);
  assert.deepEqual([...healActions({ ...base, hdrag: true, hdragT: T0 - 5000 }, T0)], []); // still dragging
  assert.deepEqual([...healActions({ ...base, asking: true, askOn: true, askBtns: 2 }, T0)], []); // user deciding
  assert.deepEqual([...healActions({ ...base, asking: true, askT: T0 - 1000, askOn: false, askBtns: 0 }, T0)], []); // ask grace period
  assert.deepEqual([...healActions({ ...base, polling: true, pollT: T0 - 1000 }, T0)], []);
});

test('stuck flags are cleared: lost pointerup, hung IPC, broken ask box', () => {
  assert.deepEqual([...healActions({ ...base, hdrag: true, hdragT: T0 - 16000 }, T0)], ['drag']);
  assert.deepEqual([...healActions({ ...base, d: true, dT: T0 - 31000 }, T0)], ['petDrag']);
  assert.deepEqual([...healActions({ ...base, dragOS: true, dragOST: T0 - 6000 }, T0)], ['dragOS']);
  assert.deepEqual([...healActions({ ...base, polling: true, pollT: T0 - 4000 }, T0)], ['poll']);
  assert.deepEqual([...healActions({ ...base, asking: true, askOn: false, askBtns: 2 }, T0)], ['ask']);
  assert.deepEqual([...healActions({ ...base, asking: true, askOn: true, askBtns: 0 }, T0)], ['ask']);
  const all = healActions({ hdrag: true, hdragT: 0, d: true, dT: 0, dragOS: true, dragOST: 0, polling: true, pollT: 0, asking: true, askOn: false, askBtns: 0 }, T0);
  assert.deepEqual([...all].sort(), ['ask', 'drag', 'dragOS', 'petDrag', 'poll']);
});

test('heal is wired: interval, global error fallback, timestamps, clickable overlays', () => {
  assert.match(html, /setInterval\(\(\)=>\{healNow\(\);/);
  assert.match(html, /addEventListener\('error',healOnErr\)/);
  assert.match(html, /addEventListener\('unhandledrejection',healOnErr\)/);
  assert.match(html, /if\(n-healErrT<5000\)return/); // error fallback rate-limited
  assert.equal((html.match(/hdragT=Date\.now\(\)/g) || []).length, 5); // 2 drag starts + 2 move handlers + friend grab
  assert.match(html, /function dragOn\(e\)\{dragOS=true;dragOST=Date\.now\(\);/);
  assert.match(html, /const HIT_SEL='[^']*#ask[^']*\.br-photo[^']*#remnote[^']*';/); // clickable list, shared by hitAt/hotRect
  assert.match(html, /el\.closest\(HIT_SEL\)/);
  assert.match(html, /if\(!row\.children\.length&&pin\.hidden\)\{done\(null\);return\}/); // empty ask box never sticks (pin-only still shows)
});

test('startup never dies on bad local data; presence rebuilds are coalesced', () => {
  assert.doesNotMatch(html, /读取作品失败/); // store.get no longer rethrows
  assert.match(html, /k\+'-bad'/); // bad raw quarantined once, defaults used
  for (const k of ['clawd-wsrec', 'clawd-shop', 'clawd-own'])
    assert.match(html, new RegExp("arrStore\\('" + k + "'\\)"), k);
  assert.match(html, /const schedulePeersUI=\(\)=>\{if\(peersUIT\)return;peersUIT=setTimeout/);
  assert.match(html, /loadNames\(allFriends\)\.then\(schedulePeersUI\);schedulePeersUI\(\);/);
  assert.doesNotMatch(html, /loadNames\(allFriends\)\.then\(renderFriends\);renderFriends\(\);/);
  assert.doesNotMatch(html, /addEventListener\('resize',\(\)=>\{lastSize='';/); // regression: resize->fit loop froze the desktop, never restore
  assert.match(html, /finally\{res\(input&&v===true\?inp\.value\.trim\(\):v\)\}/); // choose always resolves
});
