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
  const timers = [];
  const context = vm.createContext({ setTimeout: fn => { const t = { fn }; timers.push(t); return t; }, clearTimeout: t => { if (t) t.fn = null; } });
  context.fire = () => { const t = timers.splice(0); t.forEach(x => x.fn && x.fn()); };
  vm.runInContext(`
    const send=(ws,message)=>ws.messages.push(message);
    ${source.slice(start,end)}
    globalThis.open=(c,blocks=[],allowed=[],auto=false,autoJoin=false)=>matchOpen(c,new Set(blocks),new Set(allowed),auto,autoJoin);
    globalThis.join=matchJoin;globalThis.visit=matchVisit;globalThis.answer=matchAnswer;
    globalThis.update=(c,blocks=[],allowed=[],auto=false)=>matchUpdate(c,new Set(blocks),new Set(allowed),auto);
    globalThis.detach=matchDetach;globalThis.leave=matchLeave;globalThis.state=matchState;globalThis.ids=matchIds;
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

test('friends automatically gather in a shared home without starting random matching', () => {
  const s = createServer(), host = person(0), guest = person(1), other = person(2);
  s.open(host, [], [guest.by, other.by], true, true);
  assert.equal(s.open(guest, [], [host.by], true, true).host, host.peer);
  assert.equal(s.open(other, [], [host.by], true, true).host, host.peer);
  assert.equal(s.state(host).members.length, 3);
  assert.equal(s.state(guest).members.length, 3);
  assert.equal(s.state(host).matching, false);
  s.leave(guest, 'left', true);
  assert.equal(s.state(guest).host, guest.peer);
  assert.equal(s.state(host).members.length, 2);
});

test('automatic visits require mutual permission, enabled gathering, and an open home', () => {
  const s = createServer(), host = person(0), guest = person(1);
  s.open(host, [], [guest.by], true);
  assert.equal(s.open(guest, [], [], true, true).host, guest.peer);
  s.leave(guest, 'left'); s.update(host, [], [guest.by], false);
  assert.equal(s.open(guest, [], [host.by], true, true).host, guest.peer);
  s.leave(guest, 'left'); s.update(host, [], [guest.by], true);
  host.presence.vis = false;
  assert.equal(s.open(guest, [], [host.by], true, true).host, guest.peer);
  s.leave(guest, 'left'); host.presence.vis = true;
  guest.presence.vis = false;
  assert.equal(s.open(guest, [], [host.by], true, true).host, guest.peer);
});

test('automatic visits skip full and blocked homes and never move their occupants', () => {
  const s = createServer(), full = person(0), available = person(1), guest = person(2);
  const occupants = Array.from({ length: 10 }, (_, i) => person(i + 10));
  s.open(full, [], [guest.by, ...occupants.map(p => p.by)], true);
  for (const p of occupants) { s.open(p); s.visit(p, full.by); }
  s.open(available, [], [guest.by], true);
  assert.equal(s.open(guest, [], [full.by, available.by], true, true).host, available.peer);
  assert.equal(s.state(full).members.length, 11);
  s.leave(guest, 'left'); s.update(available, [guest.by], [guest.by], true);
  assert.equal(s.open(guest, [], [full.by, available.by], true, true).host, guest.peer);
  assert.equal(s.state(available).members.length, 1);
});

test('friend of a friend: mode 2 enters directly, mode 0 refuses, mode 1 asks the host and waits for a yes', () => {
  const mk = fof => { const s = createServer(), a = person(1), b = person(2), c = person(3);
    c.matchFof = fof; s.open(c, [], [b.by], false); s.open(b, [], [c.by, a.by], false); s.open(a, [], [b.by], false);
    assert.equal(s.visit(b, c.by).ok, true); return { s, a, b, c }; };
  { const { s, a, c } = mk(2); assert.equal(s.visit(a, c.by).ok, true); assert.equal(s.state(c).members.length, 3); }
  { const { s, a, c } = mk(0); assert.equal(s.visit(a, c.by).err, 'closed'); }
  { const { s, a, c } = mk(1);
    assert.equal(s.visit(a, c.by).err, 'asked');
    assert.equal(c.ws.messages.at(-1).topic, 'matchReq');
    assert.equal(s.visit(a, c.by).err, 'cool');              // cannot spam the host
    assert.equal(s.state(c).members.length, 2);              // still not inside
    assert.equal(s.answer(c, a.by, true).ok, true);
    assert.equal(s.state(c).members.length, 3);
    assert.equal(a.ws.messages.at(-1).data.ok, true); }
  { const { s, a, c } = mk(1); s.visit(a, c.by); s.answer(c, a.by, false);
    assert.equal(s.state(c).members.length, 2); assert.equal(a.ws.messages.at(-1).data.ok, false);
    assert.equal(s.answer(c, a.by, true).err, 'gone'); }     // a request can only be answered once
});

test('a friend of a friend who is blocked by the host is never asked about', () => {
  const s = createServer(), a = person(1), b = person(2), c = person(3);
  s.open(c, [a.by], [b.by], false); s.open(b, [], [c.by, a.by], false); s.open(a, [], [b.by], false);
  s.visit(b, c.by);
  assert.notEqual(s.visit(a, c.by).err, 'asked');
  assert.equal(c.ws.messages.some(m => m.topic === 'matchReq'), false);
});

test('a solo host who opened first still joins a friend home that opened later, but a host with guests never moves', () => {
  const s = createServer(), a = person(0), b = person(1), g = person(2);
  s.open(a, [], [b.by], true, true);
  s.open(b, [], [a.by], true, false);
  assert.equal(s.state(a).host, a.peer);
  assert.equal(s.open(a, [], [b.by], true, true).host, b.peer, 'asking again from an empty home moves in with the friend');
  assert.equal(s.state(b).members.length, 2);
  s.open(g, [], [b.by], true, false);
  s.open(b, [], [g.by, a.by], true, true);
  assert.equal(s.state(b).host, b.peer, 'a host who has a guest stays home');
});

test('automatic gathering does not depend on presence having arrived before the home was opened', () => {
  const s = createServer(), host = person(0), guest = person(1);
  guest.presence = {};
  s.open(host, [], [guest.by], true);
  assert.equal(s.open(guest, [], [host.by], true, true).host, host.peer);
});

test('a dropped connection keeps the room for a short grace period and the same person can come back to it', () => {
  const s = createServer(), host = person(0), guest = person(1);
  s.open(host, [], [guest.by], true); s.open(guest, [], [host.by], true, true);
  assert.equal(s.state(guest).host, host.peer);
  // guest drops and reconnects as a new connection
  guest.ws.readyState = 3; s.detach(guest);
  assert.equal(s.state(host).members.length, 2, 'room is kept while the guest is away');
  const guest2 = person(1); guest2.peer = 'peer1b';
  const back = s.open(guest2, [], [host.by], true, true);
  assert.equal(back.host, host.peer);
  assert.equal(s.state(host).members.length, 2);
  assert.ok(s.state(host).members.some(m => m.peer === 'peer1b') && !s.state(host).members.some(m => m.peer === guest.peer));
  s.fire(); // the old grace timer was cancelled, nothing changes
  assert.equal(s.state(host).members.length, 2);
});

test('the host can reconnect within the grace period and its guests stay in the same room', () => {
  const s = createServer(), host = person(0), guest = person(1);
  s.open(host, [], [guest.by], true); s.open(guest, [], [host.by], true, true);
  host.ws.readyState = 3; s.detach(host);
  assert.equal(s.state(guest).members.length, 2);
  const host2 = person(0); host2.peer = 'peer0b';
  assert.equal(s.open(host2, [], [guest.by], true).host, 'peer0b');
  assert.equal(s.state(guest).host, 'peer0b');
  assert.equal(s.state(guest).members.length, 2);
});

test('after the grace period, or when the user closes the app on purpose, the visit ends as before', () => {
  const s = createServer(), host = person(0), guest = person(1), other = person(2);
  s.open(host, [], [guest.by], true); s.open(guest, [], [host.by], true, true);
  host.ws.readyState = 3; s.detach(host); s.fire();
  assert.equal(s.state(guest).host, guest.peer, 'guest is sent home when the host never comes back');
  s.open(other, [], [guest.by], true); s.open(guest, [], [other.by], true, true);
  other.bye = true; other.ws.readyState = 3; s.detach(other);
  assert.equal(s.state(other).active, false);
});

test('someone asked to leave is not gathered back automatically, may only return when the host says yes or invites again', () => {
  const s = createServer(), host = person(0), guest = person(1);
  s.open(host, [], [guest.by], true); s.open(guest, [], [host.by], true, true);
  assert.equal(s.state(guest).host, host.peer);
  host.matchOut = new Set([guest.by]); s.leave(guest, 'removed', true);
  assert.equal(s.open(guest, [], [host.by], true, true).host, guest.peer, 'guest side does not gather back');
  assert.equal(s.open(host, [], [guest.by], true, true).host, host.peer, 'host side does not follow the guest either');
  assert.equal(s.visit(guest, host.by).err, 'asked');
  s.answer(host, guest.by, true); assert.equal(s.state(guest).host, host.peer); assert.equal(host.matchOut.has(guest.by), false);
  host.matchOut = new Set([guest.by]); s.leave(guest, 'removed', true); host.matchOut = new Set();
  assert.equal(s.visit(guest, host.by).host, host.peer, 'invited again: walks right in');
});
