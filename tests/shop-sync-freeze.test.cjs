const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const s = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const code = s.slice(s.indexOf('function ownedSame(it,x)'), s.indexOf('const HAUL=['));
const make = () => new Function(`let ITEMS=[],PACKS=[],LOOK={cx:{}},tab='dress',mode='chat',wsLook=null,writes=0,worn=[],builds=0,granted=[];
const store={set(k,v){writes++;return true}},UOK={test:()=>true},validSize=z=>z||'m',shopCanUse=()=>true,wear=it=>{worn.push(it.u);LOOK.cx[it.k]=it.u},buildDress=()=>{builds++},pkSave=()=>store.set('clawd-epk',PACKS),pkParse=u=>[{l:'',u}],pkStr=p=>p.s[0].u,customHomeId=(k,it)=>k+':'+it.id;
let n=0;const addItem=(nm,u,k,c,z,sleep)=>{const it={id:'i'+n++,n:nm,u,k,z,sleep};ITEMS.unshift(it);store.set('clawd-items',ITEMS);return it},addCustomInventory=it=>{const id=customHomeId(it.k,it);if(it.homeGranted===id)return;granted.push(id);it.homeGranted=id;store.set('clawd-items',ITEMS)};
${code}
return{ensureShopOwned,batchItems,store,get ITEMS(){return ITEMS},LOOK,get writes(){return writes},zero(){writes=0},worn,granted,get builds(){return builds}}`)();
const works = () => Array.from({ length: 50 }, (_, i) => ({ id: 's' + i, n: 'w' + i, k: i % 10 === 0 ? 'd' : i % 10 === 1 ? 'e' : 'b', u: 'art' + i, oldU: '', z: 'm', sleep: '' }));

test('商店同步核对买过的作品：没变就一次都不存，不会让程序僵住', () => {
  const o = make(), l = works(), run = () => o.batchItems(() => l.forEach(x => o.ensureShopOwned(x, true)));
  const orig = o.store.set; run(); assert.equal(o.ITEMS.length, 45); assert.equal(o.writes, 2); assert.equal(o.granted.length, 5); assert.equal(o.store.set, orig);
  o.zero(); run(); run(); assert.equal(o.writes, 0); assert.equal(o.granted.length, 5); assert.equal(o.ITEMS.length, 45); assert.equal(o.builds, 0);
});
test('作者改了画：衣柜和身上穿的都换成新的，只存一次', () => {
  const o = make(), l = works(), run = () => o.batchItems(() => l.forEach(x => o.ensureShopOwned(x, true)));
  run(); o.LOOK.cx.b = 'art5'; o.zero(); l[5] = { ...l[5], u: 'new5', oldU: 'art5', n: '新名字' }; l[7] = { ...l[7], z: 's' }; run();
  assert.equal(o.writes, 1); assert.equal(o.ITEMS.length, 45); assert.deepEqual([o.ITEMS.find(i => i.shopId === 's5').u, o.ITEMS.find(i => i.shopId === 's5').n, o.ITEMS.find(i => i.shopId === 's7').z], ['new5', '新名字', 's']); assert.equal(o.LOOK.cx.b, 'new5');
});
test('核对中途出错也会把存盘恢复原样', () => {
  const o = make(), orig = o.store.set; assert.throws(() => o.batchItems(() => { throw new Error('x'); })); assert.equal(o.store.set, orig);
});
test('商店同步走批量核对；院子重建时沿用朋友画好的图', () => {
  assert.ok(s.includes('batchItems(()=>SHOP.filter(x=>OWN.has(x.id)).forEach(x=>ensureShopOwned(x,true)))')); assert.ok(s.includes("if(g0)el.querySelector('g').replaceWith(g0)"));
});
