const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const start = source.indexOf('function avatarViewBox(');
const end = source.indexOf('\nfunction avatar(', start);
assert.ok(start >= 0 && end > start);
const viewBox = vm.runInNewContext(`(${source.slice(start, end)})`);

test('ordinary avatars keep their existing view', () => {
  assert.equal(viewBox([[0, 0, 'red'], [13, 9, 'red'], [NaN, NaN, 'red', 0, 0, 'path']]), '-1.5 -6.5 17 17');
});

test('large and shifted artwork fits inside the avatar rather than covering messages', () => {
  const pixels = [[-20, -35, 'red', 2, 3], [36, 24, 'blue', 1, 4]];
  const [x, y, width, height] = viewBox(pixels).split(' ').map(Number);
  assert.equal(width, height);
  for (const [px, py, , ph, pw] of pixels) {
    assert.ok(px >= x && py >= y);
    assert.ok(px + pw <= x + width && py + ph <= y + height);
  }
});

test('friend list translates the missing crab name without changing a supplied name', () => {
  const start = source.indexOf('function renderDM(){');
  const end = source.indexOf('\nasync function sendDM(', start);
  assert.ok(start >= 0 && end > start);
  const log = { children: [], appendChild(child) { this.children.push(child); } };
  const element = (tag, className, text) => ({
    tag, className, text, children: [],
    append(...children) { this.children.push(...children); },
    appendChild(child) { this.children.push(child); }
  });
  const context = {
    log, q: {}, dmWith: null,
    FRIENDS: { a: { name: 'Alex' }, b: { name: 'Bea', pn: 'My Crab' } },
    BLOCK: {}, DMS: {}, DMU: {},
    dmPeer: () => null, cleanName: value => value || '',
    fnm: friend => friend.name, avatar: () => element('avatar'), el: element,
    T: value => ({ '小钳': 'Xiaoqian', ' 和 ': ' and ' }[value] || value)
  };
  vm.runInNewContext(source.slice(start, end), context);
  context.renderDM();
  const labels = log.children.map(row => row.children[1].children[0].text);
  assert.deepEqual(labels, ['⚪ Alex and Xiaoqian', '⚪ Bea and My Crab']);
});
