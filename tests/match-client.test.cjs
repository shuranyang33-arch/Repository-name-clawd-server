const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const start = source.indexOf('let MATCH=null,matchSent=');
const end = source.indexOf('\nfunction refreshYard()', start);
const hereStart = source.indexOf('const hereList=()=>');
const hereEnd = source.indexOf(';', hereStart) + 1;
assert.ok(start >= 0 && end > start);
assert.ok(hereStart >= 0 && hereEnd > hereStart);
function createClient() {
  const context = vm.createContext({ setTimeout: () => 1, clearTimeout: () => {}, console });
  vm.runInContext(`
    let allFriends=[],friends=[],eligible=[],myPeer='host',visOn=true,BLOCK={},FRIENDS={},VMODE='auto',HOSTP={},hereKey='',hereT=null,room=null;
    const isFriend=p=>!!p.friend,wantHere=()=>true,pushMe=()=>{},petName=p=>'pet',nameOf=p=>p.by;
    ${source.slice(start,end)}
    ${source.slice(hereStart,hereEnd)}
    globalThis.setPeers=x=>{allFriends=x};
    globalThis.setMatch=x=>{MATCH=x};
    globalThis.enableHome=()=>{homeReady=true};
    globalThis.pick=()=>{pickFriends();return friends.map(p=>p.peer)};
    globalThis.visibleCount=()=>eligible.length;
    globalThis.here=()=>hereList();
  `, context);
  return context;
}
const peer = (n, friend) => ({ peer: `p${n}`, by: `user${String(n).padStart(8, '0')}`, friend, presence: { vis: true } });

test('ordinary yard still shows up to six of the eligible friends', () => {
  const c = createClient();
  c.setPeers(Array.from({ length: 8 }, (_, i) => peer(i, true)));
  assert.equal(c.pick().length, 6);
  assert.equal(c.visibleCount(), 8);
});

test('a host sees room members, not old-style friends who have not entered', () => {
  const c = createClient(), matched = Array.from({ length: 8 }, (_, i) => peer(i, false));
  const regular = Array.from({ length: 6 }, (_, i) => peer(i + 20, true));
  c.setPeers([...matched, ...regular]);
  c.setMatch({ host: 'host', members: [{ peer: 'host', by: 'host00000001' }, ...matched] });
  const result = c.pick();
  assert.equal(result.length, 8);
  assert.ok(matched.every(p => result.includes(p.peer)));
  assert.ok(regular.every(p => !result.includes(p.peer)));
});

test('a guest sees only room members, not unrelated ordinary visitors', () => {
  const c = createClient(), host = peer(0, false), other = peer(1, false), regular = peer(2, true);
  c.setPeers([host, other, regular]);
  c.setMatch({ host: host.peer, members: [host, other, { peer: 'host', by: 'guest0000001' }] });
  assert.equal(Array.from(c.pick()).join(','), 'p0,p1');
  assert.equal(c.here().length, 0);
});

test('a host presence only lists friends, not guests they just met', () => {
  const c = createClient(), stranger = peer(0, false), friend = peer(1, true);
  c.enableHome();
  c.setPeers([stranger, friend]);
  c.setMatch({ host: 'host', members: [{ peer: 'host', by: 'host00000001' }, stranger, friend] });
  c.pick();
  assert.equal(c.here().length, 1);
  assert.equal(c.here()[0][2], friend.by);
});
