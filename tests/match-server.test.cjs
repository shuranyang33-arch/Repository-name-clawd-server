const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const start = source.indexOf('const MATCH_ROOMS =');
const end = source.indexOf("\nwss.on('connection'", start);
assert.ok(start >= 0 && end > start);
function createServer() {
  const context = vm.createContext({});
  vm.runInContext(`
    const send=(ws,message)=>ws.messages.push(message);
    ${source.slice(start,end)}
    globalThis.open=(c,blocks=[],allowed=[])=>matchOpen(c,new Set(blocks),new Set(allowed));
    globalThis.join=matchJoin;globalThis.visit=matchVisit;
    globalThis.update=(c,blocks=[],allowed=[])=>matchUpdate(c,new Set(blocks),new Set(allowed));
    globalThis.leave=matchLeave;globalThis.state=matchState;globalThis.ids=matchIds;
  `, context);
  return context;
}
const person = n => ({ by: `user${String(n).padStart(8, '0')}`, peer: `peer${n}`, room: 'clawd', presence: { vis: true }, ws: { readyState: 1, messages: [] } });

test('a matching host accepts at most ten guests and then the next user waits at home', () => {
  const s = createServer(), host = person(0);
  s.open(host); s.join(host);
  for (let i = 1; i <= 10; i++) { const guest = person(i); s.open(guest); assert.equal(s.join(guest).host, host.peer); }
  const next = person(11);
  s.open(next);
  assert.equal(s.join(next).host, next.peer);
  assert.equal(s.state(host).members.length, 11);
});

test('a home does not accept strangers without matching and duplicate windows cannot open', () => {
  const s = createServer(), host = person(0), guest = person(1), blockedWindow = person(0);
  s.open(host); s.open(guest);
  assert.equal(s.join(guest).host, guest.peer);
  assert.equal(s.open(blockedWindow).err, 'active');
  assert.equal(s.state(host).members.length, 1);
});

test('a closed home can still visit others but never accepts visitors', () => {
  const s = createServer(), host = person(0), guest = person(1), target = person(2);
  host.presence.vis = false;
  s.open(host, [], [guest.by]); s.open(guest); s.open(target, [], [guest.by]);
  assert.equal(s.visit(guest, host.by).err, 'closed');
  assert.equal(s.visit(guest, target.by).host, target.peer);
  assert.equal(s.state(host).members.length, 1);
  const closed = person(3); closed.presence.vis = false; s.open(closed);
  assert.equal(s.join(closed).err, 'closed');
});

test('friend visits require permission, respect blocking, and share the same room', () => {
  const s = createServer(), host = person(0), guest = person(1), other = person(2);
  s.open(host, [], [guest.by]); s.open(guest); s.open(other);
  assert.equal(s.visit(other, host.by).err, 'closed');
  assert.equal(s.visit(guest, host.by).host, host.peer);
  assert.equal(s.state(host).members.length, 2);
  assert.equal(s.state(guest).members.length, 2);
  s.update(host, [guest.by], [guest.by]);
  assert.equal(s.state(guest).host, guest.peer);
  assert.equal(s.state(host).members.length, 1);
});

test('going out closes your home and returns its visitors to their homes', () => {
  const s = createServer(), host = person(0), guest = person(1), target = person(2);
  s.open(host, [], [guest.by]); s.open(guest); s.open(target, [], [host.by]);
  s.visit(guest, host.by);
  assert.equal(s.visit(host, target.by).host, target.peer);
  assert.equal(s.state(guest).host, guest.peer);
  assert.equal(guest.ws.messages.at(-1).data.reason, 'host-left');
});

test('a guest leaving returns home; the host disconnecting returns everyone home', () => {
  const s = createServer(), host = person(0), guest = person(1), other = person(2);
  s.open(host, [], [guest.by, other.by]); s.open(guest); s.open(other);
  s.visit(guest, host.by); s.visit(other, host.by);
  s.leave(guest, 'left', true);
  assert.equal(s.state(guest).host, guest.peer);
  assert.equal(s.state(host).members.length, 2);
  s.leave(host, 'disconnected');
  assert.equal(s.state(other).host, other.peer);
  assert.equal(other.ws.messages.at(-1).data.reason, 'host-left');
});
