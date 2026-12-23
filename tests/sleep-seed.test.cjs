const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const start = html.indexOf('const wsMF=');
const end = html.indexOf('\n', html.indexOf('wsSleepSet=()=>', start));
assert.ok(start > 0 && end > start, 'sleep seed helpers must exist');

function setup() {
  const context = vm.createContext({});
  vm.runInContext('var wsFr=[new Map()],wsAltFr=[new Map()],wsSleepMode=false;' + html.slice(start, end).replace(/const wsMF/, 'var wsMF').replace('const wsSleepFrames','var wsSleepFrames').replace(/let wsSleepSeed/,'var wsSleepSeed').replace('const wsSer', 'var wsSer'), context);
  return context;
}

test('a sleep picture that is still the untouched copy of the first frame counts as not drawn', () => {
  const c = setup();
  vm.runInContext("wsAltFr=[new Map([['1,1','R'],['2,1','R']])];wsSleepSeed=wsSer(wsAltFr[0])", c);
  assert.equal(vm.runInContext('wsSleepSet()', c), false);
});

test('editing the seeded copy (closing the eyes) counts as a real sleep picture', () => {
  const c = setup();
  vm.runInContext("wsAltFr=[new Map([['1,1','R'],['2,1','R']])];wsSleepSeed=wsSer(wsAltFr[0]);wsAltFr[0].set('2,1','K')", c);
  assert.equal(vm.runInContext('wsSleepSet()', c), true);
});

test('a hand-drawn sleep picture with no seed, and an empty one, behave as before', () => {
  const c = setup();
  assert.equal(vm.runInContext('wsSleepSet()', c), false);
  vm.runInContext("wsAltFr=[new Map([['0,0','R']])];wsSleepSeed=null", c);
  assert.equal(vm.runInContext('wsSleepSet()', c), true);
});
