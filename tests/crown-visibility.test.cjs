const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');

function createClient(king, by, hidden) {
  const start = source.indexOf('function kingBy(');
  const end = source.indexOf('async function shopBuy(', start);
  const showStart = source.indexOf('function showName()');
  const showEnd = source.indexOf('\n', showStart);
  assert.ok(start >= 0 && end > start && showStart >= 0 && showEnd > showStart);
  const context = vm.createContext({ king, by, hidden });
  vm.runInContext(`
    let KING=king, CROWN_HIDDEN=hidden, PNAME='小钳';
    const elements={ttl:{},cSolo:{},sChat:{}};
    const $=id=>elements[id], myBy=()=>by, petName=p=>p.presence.pn;
    const dmBadge=()=>{}, pet={setAttribute(){}}, LITE=true, T=x=>x;
    ${source.slice(start, end)}
    ${source.slice(showStart, showEnd)}
    globalThis.names=(p)=>({mine:myCrownName(),friend:friendCrownName(p)});
    globalThis.toggle=()=>{CROWN_HIDDEN=!CROWN_HIDDEN;crownMe();return elements.ttl.textContent};
  `, context);
  return context;
}

test('crown appears by names only for the current visible winner', () => {
  const client = createClient('winner', 'winner', false);
  const person = (by, hidden) => ({ by, presence: { pn: '小蓝', crownHidden: hidden } });
  assert.equal(client.names(person('winner', false)).mine, '小钳 👑');
  assert.equal(client.names(person('winner', false)).friend, '小蓝 👑');
  assert.equal(client.names(person('WINNER', true)).friend, '小蓝');
  assert.equal(client.names(person('other', false)).friend, '小蓝');
  assert.equal(client.toggle(), '小钳');
  assert.equal(client.toggle(), '小钳 👑');
});

test('a remote hidden setting is respected without hiding other users', () => {
  const viewer = createClient('author', 'viewer', false);
  const author = { by: 'author', presence: { pn: '作者', crownHidden: true } };
  assert.equal(viewer.names(author).friend, '作者');
  author.presence.crownHidden = false;
  assert.equal(viewer.names(author).friend, '作者 👑');
  assert.equal(viewer.names(author).mine, '小钳');
});
