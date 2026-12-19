const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const dbStart = source.indexOf('let dbQueue =');
const dbEnd = source.indexOf('// 只有能长期保存', dbStart);
const persistStart = source.indexOf('function persistRecord(');
const persistEnd = source.indexOf('\nconst persistGift', persistStart);
assert.ok(dbStart >= 0 && dbEnd > dbStart && persistStart >= 0 && persistEnd > persistStart);

function createDb(storage, calls) {
  const fetch = async (url, opts) => {
    const commands = JSON.parse(opts.body);
    calls.push(commands);
    return { ok: true, json: async () => commands.map(cmd => {
      const key = cmd[1] + ':' + cmd[2];
      if (cmd[0] === 'HSET') { storage.set(key, cmd[3]); return { result: 1 }; }
      if (cmd[0] === 'HDEL') { storage.delete(key); return { result: 1 }; }
      if (cmd[0] === 'HGETALL') {
        const out = [];
        for (const [k, v] of storage) if (k.startsWith(cmd[1] + ':')) out.push(k.slice(cmd[1].length + 1), v);
        return { result: out };
      }
      return { result: 1 };
    }) };
  };
  const context = vm.createContext({
    fetch, AbortSignal, console, Buffer,
    crypto: require('node:crypto'), zlib: require('node:zlib'),
    setTimeout: () => 1,
  });
  vm.runInContext(`
    const USE_DB=true,DB_URL='https://example.invalid',DB_TOK='test';
    ${source.slice(dbStart, dbEnd)}
    const SAVE=new PMap('save'), SMALL=new PMap('small');
    ${source.slice(persistStart, persistEnd)}
    dbReady=true;
    globalThis.api={SAVE,SMALL,flushDB,persistRecord,loadDB,encodeStored,decodeStored};
  `, context);
  return context.api;
}

const bigSave = coins => {
  const data = { v: 1, home: { coins, pocket: 50 }, life: { on: true },
    mom: Array.from({ length: 800 }, (_, i) => ({ t: '小钳今天去赶海捡到了贝壳第' + i + '次', n: 1 })),
    hist: Array.from({ length: 100 }, (_, i) => ({ role: 'user', content: '你好呀小钳，今天过得怎么样 ' + i })),
    friends: {}, fond: {}, plaza: [] };
  return { rev: 5, updatedAt: 1, device: 'desktop', data,
    backups: [1, 2, 3].map(r => ({ rev: r, updatedAt: r, device: 'desktop', data })) };
};

test('big records are stored compressed and read back intact; old plain JSON still loads', async () => {
  const storage = new Map(), calls = [];
  const db = createDb(storage, calls);
  const rec = bigSave(123456);
  db.SAVE.set('alice001', rec);
  await db.flushDB();
  const stored = storage.get('clawd:save:alice001');
  assert.ok(stored.startsWith('gz1:'), 'big record uses compressed format');
  assert.ok(stored.length < JSON.stringify(rec).length / 4,
    `compressed ${stored.length} vs raw ${JSON.stringify(rec).length}`);
  assert.equal(JSON.stringify(db.decodeStored(stored)), JSON.stringify(rec));

  // 旧格式（纯 JSON）+ 新格式一起重启读回，都不能丢
  storage.set('clawd:save:bob00002', JSON.stringify(bigSave(777)));
  const db2 = createDb(storage, []);
  await db2.loadDB();
  assert.equal(db2.SAVE.get('alice001').data.home.coins, 123456);
  assert.equal(db2.SAVE.get('alice001').backups.length, 3);
  assert.equal(db2.SAVE.get('bob00002').data.home.coins, 777);
});

test('unchanged values are not rewritten; persistRecord + flush writes once', async () => {
  const storage = new Map(), calls = [];
  const db = createDb(storage, calls);
  const hsets = () => calls.flat().filter(c => c[0] === 'HSET').length;

  db.SAVE.set('alice001', bigSave(100));
  await db.persistRecord('save', 'alice001'); // 立即落盘
  await db.flushDB(); // 防抖那批不该再写第二遍
  assert.equal(hsets(), 1);

  db.SAVE.set('alice001', bigSave(100)); // 相同值反复 set
  await db.flushDB();
  assert.equal(hsets(), 1);

  db.SAVE.set('alice001', bigSave(200)); // 真变了才写
  await db.flushDB();
  assert.equal(hsets(), 2);

  db.SAVE.delete('alice001');
  await db.flushDB();
  db.SAVE.delete('alice001');
  await db.flushDB();
  assert.equal(calls.flat().filter(c => c[0] === 'HDEL').length, 1);
});

test('small records stay plain JSON; loaded records are not rewritten unchanged', async () => {
  const storage = new Map([['clawd:small:k1', JSON.stringify({ coins: 5 })]]);
  const calls = [];
  const db = createDb(storage, calls);
  await db.loadDB();
  assert.equal(db.SMALL.get('k1').coins, 5);
  db.SMALL.set('k1', { coins: 5 }); // 和库里一样，不写
  await db.flushDB();
  assert.equal(calls.flat().filter(c => c[0] === 'HSET').length, 0);
  db.SMALL.set('k2', { coins: 6 });
  await db.flushDB();
  assert.equal(storage.get('clawd:small:k2'), JSON.stringify({ coins: 6 }));
});
