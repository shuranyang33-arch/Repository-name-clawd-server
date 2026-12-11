const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const start = source.indexOf('function mailFor(');
const end = source.indexOf('\nconst info =', start);
assert.ok(start >= 0 && end > start);

test('periodic cleanup removes only expired offline messages', () => {
  const ttl = 7 * 864e5;
  const now = 2 * ttl;
  class Mail extends Map {
    set(key, value) { this.writes = (this.writes || 0) + 1; return super.set(key, value); }
    delete(key) { this.writes = (this.writes || 0) + 1; return super.delete(key); }
  }
  const mail = new Mail([
    ['mixed', [{ at: now - ttl }, { at: now - ttl + 1 }]],
    ['expired', [{ at: now - ttl - 1 }]],
    ['fresh', [{ at: now }]]
  ]);
  mail.writes = 0;
  const context = { MAIL: mail, MAIL_TTL: ttl };
  vm.runInNewContext(source.slice(start, end), context);
  context.expireMail(now);

  assert.equal(mail.has('expired'), false);
  assert.equal(mail.get('mixed').length, 1);
  assert.equal(mail.get('mixed')[0].at, now - ttl + 1);
  assert.equal(mail.get('fresh')[0].at, now);
  assert.equal(mail.writes, 2);
  context.expireMail(now);
  assert.equal(mail.writes, 2);
});

test('hourly cleanup also checks offline messages', () => {
  const start = source.indexOf('// 每小时清一次');
  const end = source.indexOf('\nserver.listen(', start);
  assert.ok(start >= 0 && end > start);
  let callback, interval, checkedAt;
  const context = {
    setInterval(fn, ms) { callback = fn; interval = ms; return { unref() {} }; },
    expireMail(now) { checkedAt = now; },
    pushRate: new Map(), pushIpRate: new Map(), mailRate: new Map(), mailIpRate: new Map(),
    adminFails: new Map(), aiDay: new Date().toDateString(), aiUse: new Map(), aiIpUse: new Map()
  };
  vm.runInNewContext(source.slice(start, end), context);
  assert.equal(interval, 3600e3);
  callback();
  assert.equal(typeof checkedAt, 'number');
});
