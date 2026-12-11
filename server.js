// 小钳 联机服务器：转发串门、戳一戳、群聊、猜拳，并保存兑换码。
// 运行：npm install && npm start    （端口用环境变量 PORT，默认 8787）
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 8787;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
/* ---------- 存储：免费服务器重启会清空内存和硬盘 ----------
   在 Render 的 Environment 里填上 Upstash（免费 Redis）的 UPSTASH_REDIS_REST_URL 和 UPSTASH_REDIS_REST_TOKEN，
   漂流瓶、离线留言、手机推送地址、兑换码就会存进数据库，重启不丢。没填就和以前一样只放内存。 */
const DB_URL = String(process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
const DB_TOK = String(process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const USE_DB = /^https:\/\//.test(DB_URL) && !!DB_TOK;
async function kv(cmds) {
  const r = await fetch(DB_URL + '/pipeline', { method: 'POST', headers: { authorization: 'Bearer ' + DB_TOK, 'content-type': 'application/json' }, body: JSON.stringify(cmds), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('数据库 HTTP ' + r.status);
  return r.json();
}
const DIRTY = new Map(); let flushT = null, dbReady = !USE_DB;
const COLL = {}; // 名字 -> { get(k), enc(v), dec(v), put(k,v) }
function dirty(coll, k) {
  if (!USE_DB) return;
  if (!DIRTY.has(coll)) DIRTY.set(coll, new Set());
  DIRTY.get(coll).add(String(k));
  if (!flushT) flushT = setTimeout(flushDB, 1500);
}
async function flushDB() {
  flushT = null; if (!dbReady) { flushT = setTimeout(flushDB, 3000); return; }
  const cmds = [], undo = [];
  for (const [coll, keys] of DIRTY) for (const k of keys) {
    const c = COLL[coll], v = c.get(k);
    cmds.push(v == null ? ['HDEL', 'clawd:' + coll, k] : ['HSET', 'clawd:' + coll, k, JSON.stringify(c.enc(v))]); undo.push([coll, k]);
  }
  DIRTY.clear(); if (!cmds.length) return;
  try { for (let i = 0; i < cmds.length; i += 200) await kv(cmds.slice(i, i + 200)); }
  catch (e) { console.log('存数据库失败，稍后重试：', e.message); undo.forEach(([c, k]) => dirty(c, k)); }
}
// 会自己记账的 Map：set / delete 时标记要存
class PMap extends Map {
  constructor(coll, enc = v => v, dec = v => v) { super(); COLL[coll] = { get: k => Map.prototype.get.call(this, k), enc, dec, put: (k, v) => Map.prototype.set.call(this, k, v) }; this.coll = coll; }
  set(k, v) { super.set(k, v); if (this.coll) dirty(this.coll, k); return this; }
  delete(k) { const r = super.delete(k); if (r) dirty(this.coll, k); return r; }
}
async function loadDB() {
  if (!USE_DB) return;
  const names = Object.keys(COLL);
  for (let tries = 0; ; tries++) {
    try {
      const res = await kv(names.map(n => ['HGETALL', 'clawd:' + n]));
      res.forEach((r, i) => { const c = COLL[names[i]], a = (r && r.result) || []; for (let j = 0; j + 1 < a.length; j += 2) { try { c.put(a[j], c.dec(JSON.parse(a[j + 1]))); } catch {} } });
      dbReady = true; console.log('数据库已连上：', names.map(n => n).join(' / '));
      return;
    } catch (e) { console.log('连数据库失败：', e.message); if (tries > 20) { console.log('先只用内存'); dbReady = true; return; } await new Promise(r => setTimeout(r, 5000)); }
  }
}
// 只有能长期保存（挂了硬盘 DATA_DIR 或者连了数据库）才发短兑换码
const PERSIST = !!process.env.DATA_DIR || USE_DB;
const TOPICS = new Set(['gchat', 'note', 'poke', 'rps', 'dmr', 'dmt']);
const gRate = new Map(); setInterval(() => gRate.clear(), 10 * 60000);
const MAX_CODES = 20000;
// AI 聊天（可选）：在 Render 的 Environment 里填 AI_KEY 就会打开
// 默认用智谱的免费模型 glm-4-flash；换别家（OpenAI 兼容接口）就改 AI_URL 和 AI_MODEL
const AI_KEY = process.env.AI_KEY || '';
const AI_URL = process.env.AI_URL || 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
const AI_MODEL = process.env.AI_MODEL || 'glm-4-flash';
const AI_DAILY = +process.env.AI_DAILY || 150; // 每个人每天最多问几句
const AI_IP_DAILY = +process.env.AI_IP_DAILY || 600; // 同一来源地址每日总量，防止客户端轮换 UID 绕过限额
const aiUse = new Map(), aiIpUse = new Map(); let aiDay = new Date().toDateString();
async function askAI(msgs) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 45000);
  try {
    const r = await fetch(AI_URL, { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + AI_KEY },
      body: JSON.stringify({ model: AI_MODEL, messages: msgs, max_tokens: 600, temperature: 0.9 }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && (j.error.message || j.error.code)) || ('HTTP ' + r.status));
    const t = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    if (!t) throw new Error('AI 没回话');
    return String(t);
  } finally { clearTimeout(tm); }
}

// 漂流瓶：玩家自愿扔进海里的装扮。只放在内存里，服务器重启会清空，
// 所以每个人的软件一上线会把自己扔过的再扔回来。被 2 个不同的人举报就下架。
const seaEnc = v => ({ ...v, rep: [...(v.rep || [])] }), seaDec = v => ({ ...v, rep: new Set(Array.isArray(v.rep) ? v.rep : []) });
const SEA = new PMap('sea', seaEnc, seaDec); const SEA_BAN = new PMap('seaban', seaEnc, seaDec); // key -> 下架时的记录（后台能看到、能恢复）
const SEA_U = /^(?:[.WRrKGgPpBbNnSYLlACDEFHIJ\u4000-\u8378]{256}(?:\^[.WRrKGgPpBbNnSYLlACDEFHIJ\u4000-\u8378]{256}){0,7}|[.WRrKGgPpBbNnSYLlACDEFHIJ\u4000-\u8378]{480}(?:\^[.WRrKGgPpBbNnSYLlACDEFHIJ\u4000-\u8378]{480}){0,7}|[.WRrKGgPpBbNnSYLlACDEFHIJ\u4000-\u8378]{1920}(?:\^[.WRrKGgPpBbNnSYLlACDEFHIJ\u4000-\u8378]{1920}){0,7})(?:~(?:[0-9a-f]{6}){1,17281})?$/; const SEA_K = new Set(['f', 'g', 's', 'x', 'h', 'u', 'v', 'b', 'd', 'q']);
// 表情包（k = 'e'）：最多 8 张 24×20 的图，每张前面一个 1~4 字的名字：「名字:图|名字:图…」
const EPK = /^[^:|~\u0000-\u001f]{1,4}:[.WRrKGgPpBbNnSYLlACDEFHIJ\u4000-\u8378]{480}(?:\^[.WRrKGgPpBbNnSYLlACDEFHIJ\u4000-\u8378]{480}){0,7}(?:~(?:[0-9a-f]{6}){1,17281})?(?:\|[^:|~\u0000-\u001f]{1,4}:[.WRrKGgPpBbNnSYLlACDEFHIJ\u4000-\u8378]{480}(?:\^[.WRrKGgPpBbNnSYLlACDEFHIJ\u4000-\u8378]{480}){0,7}(?:~(?:[0-9a-f]{6}){1,17281})?){0,7}$/;
const itemOK = (k, u) => k === 'e' ? EPK.test(u) && u.split('|').every(p => /[^.]/.test(p.slice(p.indexOf(':') + 1).split('~')[0])) : SEA_K.has(k) && SEA_U.test(u) && /[^.]/.test(u.split('~')[0]);
const sizeOK = z => z == null || ['s', 'm', 'l'].includes(z);
const sleepOK = (k, u) => u == null || u === '' || (k === 'b' && typeof u === 'string' && SEA_U.test(u) && /[^.]/.test(u.split('~')[0]));
const itemMetaOK = (k, m) => sizeOK(m.z) && sleepOK(k, m.sleep);
const FIT_K = new Set(['f', 'g', 's', 'x', 'h', 'u', 'v']);
function cleanFit(v) {
  if (!v || typeof v !== 'object') return null;
  const part = x => {
    if (!x || typeof x !== 'object' || !Number.isFinite(x.scale) || !Number.isFinite(x.dx) || !Number.isFinite(x.dy) ||
      x.scale < .5 || x.scale > 2 || x.dx < -8 || x.dx > 8 || x.dy < -8 || x.dy > 8) return null;
    return { scale: Math.round(x.scale * 10) / 10, dx: Math.round(x.dx * 2) / 2, dy: Math.round(x.dy * 2) / 2 };
  };
  const crab = part(v.crab), person = part(v.person);
  return crab && person ? { crab, person } : null;
}
const BAD = /(傻逼|傻b|煞笔|sb|操你|草你|日你|cnm|nmsl|妈的|鸡巴|屌|逼|婊|贱人|去死|色情|黄图|约炮|裸|fuck|shit|bitch|cunt|dick|porn|sex|nigg|nazi|hitler)/i;
// 带话的漂流瓶：写一句话 + 必须放一样东西（贝壳 或 自己画的装扮）。一个瓶子只会被一个人捞到；捞到的人可以回一句，回信等扔瓶子的人上线来取
// 投稿上架：玩家把自己画的装扮投上来，后台审核通过就进 SHOP，所有人上线都会拿到（常驻）。SHOP_N：给投稿人的「上架啦」提醒
// 身份钥匙：id（by）会发给同房间所有人，光知道 id 不能冒充。新版客户端连上时带一把只有自己知道的钥匙（k），
// 第一次带钥匙连上就把它记下（只存哈希）；之后这个 id 必须带对钥匙才能连。没记过钥匙的老客户端暂时照旧能连
const AUTH = new PMap('auth');
const SHOP = new PMap('shop'); const SUBQ = new PMap('subq'); const SHOP_N = new PMap('shopn');
const ITEM_FIT = new PMap('itemfit');
// 商店买断：SHOP_O 每个人买过的（id 列表，永久）；SHOP_E 作者还没领的收入（贝壳 + 谁买了什么），作者上线 shopList 时一次领走
const SHOP_O = new PMap('shopo'); const SHOP_E = new PMap('shope'); const buyRate = new Map();
const shopP = v => Math.max(1, Math.min(9999, (v && v.p) | 0 || 10)); // 作者定价 1~9999
// 贝壳往来：GIFT 别人送我的（贝壳 / 装扮），我上线 giftGet 一次领走
// 官方兑换码：后台发的，送贝壳；可以限人数、限天数，每个人每个码只能用一次
const GC = new PMap('gcode'), GCU = new PMap('gcused'); const gcRate = new Map();
const gcKey = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
// 推荐码：每人一个 6 位码。新人（第一次连上 7 天内）填朋友的码，两边各得 REF_C 贝壳；推荐人每周最多拿 10 次
const REF_C = 50, REF_WEEK = 10;
const FIRST = new PMap('first'), REFK = new PMap('refk'), REFM = new PMap('refm'), REFU = new PMap('refu'), REFN = new PMap('refn');
const GIFT = new PMap('gift');
// 作者收入榜：SHOP_W 每周一份（周一开始，北京时间），{ by: { c, nick } }，卖出 + 打赏都算
const SHOP_W = new PMap('shopw');
const weekId = (t = Date.now()) => String(Math.floor((t + 8 * 3600e3 - 4 * 86400e3) / (7 * 86400e3)));
const okBy = v => typeof v === 'string' && /^[a-z0-9]{8,40}$/i.test(v);
function addEarn(author, nick, c) { const w = weekId(), o = SHOP_W.get(w) || {}; const e = o[author] || { c: 0, nick: '' }; e.c += c; if (nick) e.nick = nick; o[author] = e; SHOP_W.set(w, o); }
function shopKing() { const top = o => Object.entries(o || {}).sort((a, b) => b[1].c - a[1].c)[0]; const last = top(SHOP_W.get(String(+weekId() - 1))); const now = top(SHOP_W.get(weekId())); return (last || now || [''])[0]; }
function giftPush(to, x) { const l = GIFT.get(to) || []; l.push({ ...x, t: Date.now() }); GIFT.set(to, l); while (GIFT.size > 20000) GIFT.delete(GIFT.keys().next().value); }
const BTL = new PMap('btl'); const BTL_P = new PMap('btlp'); const BTL_R = new PMap('btlr'); const BTL_REP = new PMap('btlrep');
const btlRate = new Map();
const btlTxt = v => String(v || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, 120);
const btlName = v => String(v || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 12);
const seaKey = (k, u) => crypto.createHash('sha1').update(k + ':' + u).digest('hex').slice(0, 16);
fs.mkdirSync(DATA_DIR, { recursive: true });
const CODES_FILE = path.join(DATA_DIR, 'codes.json');
let codes = {};
try { codes = JSON.parse(fs.readFileSync(CODES_FILE, 'utf8')) || {}; } catch { codes = {}; }
COLL.codes = { get: k => codes[k], enc: v => v, dec: v => v, put: (k, v) => { codes[k] = v; } };
let saveT = null;
function saveCodes() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    fs.writeFile(CODES_FILE + '.tmp', JSON.stringify(codes), e => {
      if (!e) fs.rename(CODES_FILE + '.tmp', CODES_FILE, () => {});
    });
  }, 1000);
}

// 手机网页版：/m 是页面，另外几个是"添加到主屏幕"要用的文件
// iOS 主屏幕 App 和 Safari 的存储是分开的：配对信息放在 /m?u=… 的查询串里，
// 服务器在返回 /m 时就把它写进 manifest 链接，manifest 的 start_url 也带上它，
// 这样「添加到主屏幕」（包括「作为网页 App 打开」）后从图标打开也能认出是谁。
// h 只允许 URL 编码过的查询串里会出现的字符。
const cleanQ = h => { h = String(h || '').slice(0, 800); return /^[A-Za-z0-9%._~=&+-]*$/.test(h) && /(^|&)u=[A-Za-z0-9]{8,}/.test(h) ? h : ''; };
const manifestFor = h => {
  h = cleanQ(h);
  return JSON.stringify({ id: '/m', name: '小钳 小螃蟹', short_name: '小钳', start_url: '/m' + (h ? '?' + h : ''), scope: '/', display: 'standalone', background_color: '#fbf3ec', theme_color: '#d97757', icons: [{ src: '/icon.png', sizes: '256x256', type: 'image/png', purpose: 'any' }] });
};
const SW = "self.addEventListener('install',e=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',()=>{});" +
  "self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={body:e.data&&e.data.text()}}" +
  "e.waitUntil(self.registration.showNotification(d.title||'小钳 🦀',{body:d.body||'',icon:'/icon.png',badge:'/icon.png',tag:d.tag||undefined,data:{u:d.u||''}}))});" +
  "self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{const u=e.notification.data&&e.notification.data.u;for(const c of l){try{const x=new URL(c.url);if(x.pathname==='/m'&&(!u||x.searchParams.get('u')===u))return c.focus()}catch{}}return self.clients.openWindow('/m'+(u?'?u='+encodeURIComponent(u):''))}))});";

// ---------- 手机推送（Web Push，不用公众号）----------
// 手机主屏幕 App 点「打开提醒」后，把订阅交给服务器，服务器加密成一串「推送地址」(token)。
// token 由电脑上的小螃蟹保存，并放进在线状态里让好友也存一份；谁要提醒你，就带上它请服务器代发。
// 服务器本身不用存任何东西（Render 免费版重启会清空），密钥由 ADMIN_KEY / AI_KEY 推出来，重启后不变。
const PUSH_SECRET = (() => {
  const s = process.env.PUSH_SECRET || process.env.ADMIN_KEY || process.env.AI_KEY;
  if (s) return Buffer.from(s);
  const f = path.join(DATA_DIR, 'push-secret');
  try { return fs.readFileSync(f); } catch {}
  const r = crypto.randomBytes(32); try { fs.writeFileSync(f, r); } catch {} return r;
})();
const b64u = b => Buffer.from(b).toString('base64url');
const hk = (info, n) => Buffer.from(crypto.hkdfSync('sha256', PUSH_SECRET, Buffer.from('clawd'), Buffer.from(info), n));
const VAPID = (() => {
  const d = hk('vapid-p256', 32);
  const ecdh = crypto.createECDH('prime256v1'); ecdh.setPrivateKey(d);
  const pub = ecdh.getPublicKey(); // 65 字节：04 || x || y
  const key = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: b64u(d), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) } });
  return { pub, pubB64: b64u(pub), key };
})();
const TOK_KEY = hk('push-token', 32);
const PUSH_HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
function makeTok(by, sub) {
  const iv = crypto.randomBytes(12); const c = crypto.createCipheriv('aes-256-gcm', TOK_KEY, iv);
  const ct = Buffer.concat([c.update(JSON.stringify({ b: by, e: sub.endpoint, p: sub.keys.p256dh, a: sub.keys.auth })), c.final()]);
  return b64u(Buffer.concat([iv, ct, c.getAuthTag()]));
}
function readTok(tok) {
  try {
    const raw = Buffer.from(String(tok), 'base64url'); if (raw.length < 40 || raw.length > 1200) return null;
    const d = crypto.createDecipheriv('aes-256-gcm', TOK_KEY, raw.subarray(0, 12)); d.setAuthTag(raw.subarray(raw.length - 16));
    const o = JSON.parse(Buffer.concat([d.update(raw.subarray(12, raw.length - 16)), d.final()]).toString('utf8'));
    return o && typeof o.b === 'string' && typeof o.e === 'string' ? o : null;
  } catch { return null; }
}
function okSub(s) {
  try { const u = new URL(s.endpoint); return u.protocol === 'https:' && PUSH_HOSTS.test(u.hostname) && typeof s.keys?.p256dh === 'string' && typeof s.keys?.auth === 'string' && s.endpoint.length < 1000; } catch { return false; }
}
const vapidJwt = new Map(); // aud -> [jwt, 过期时间]
function vapidAuth(endpoint) {
  const aud = new URL(endpoint).origin; const c = vapidJwt.get(aud);
  if (c && c[1] > Date.now() + 3600e3) return c[0];
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const sub = process.env.RENDER_EXTERNAL_URL || 'https://repository-name-clawd-server.onrender.com';
  const unsigned = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + b64u(JSON.stringify({ aud, exp, sub }));
  const sig = crypto.sign('sha256', Buffer.from(unsigned), { key: VAPID.key, dsaEncoding: 'ieee-p1363' });
  const jwt = unsigned + '.' + b64u(sig); vapidJwt.set(aud, [jwt, exp * 1000]); return jwt;
}
// RFC 8291（aes128gcm）加密推送内容
function encryptPush(o, payload) {
  const ua = Buffer.from(o.p, 'base64url'), auth = Buffer.from(o.a, 'base64url');
  const eph = crypto.createECDH('prime256v1'); eph.generateKeys(); const as = eph.getPublicKey();
  const shared = eph.computeSecret(ua);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', shared, auth, Buffer.concat([Buffer.from('WebPush: info\0'), ua, as]), 32));
  const salt = crypto.randomBytes(16);
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([as.length]), as, ct]);
}
async function webPush(o, msg) {
  msg = { ...msg, u: o.b };
  const body = encryptPush(o, JSON.stringify(msg).slice(0, 3000));
  const r = await fetch(o.e, { method: 'POST', body, headers: { 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '86400', urgency: 'high', authorization: 'vapid t=' + vapidAuth(o.e) + ', k=' + VAPID.pubB64 } });
  return r.status;
}
const pushRate = new Map(), pushIpRate = new Map(); // 每人每小时最多 60 条；同一来源每小时最多 120 条
const PUSH_MINE = new PMap('push'); // by -> 最新 token（连了数据库就存下来；没连的话重启就没了，靠电脑和好友带回来）
// ---------- 上帝视角（后台）：在 Render 的 Environment 里设 ADMIN_KEY 才能用 ----------
// 只管漂流瓶这类公开内容；私信（小纸条、敲门）服务器不存，后台也看不到。
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const adminFails = new Map(); // ip -> [次数, 开始时间]
function clientIp(req) {
  // Render 公网流量经过 Cloudflare；它校验 CF-Connecting-IP，避免客户端伪造 X-Forwarded-For。
  // 非 Render 环境没有可信代理头时退回 socket 地址，不直接信任可由客户端填写的 X-Forwarded-For。
  // 在 Render 上却没有 CF-Connecting-IP 时，socket 地址是 Render 的代理，所有人都一样：返回空串，按来源地址的限额就跳过，免得大家共用一份额度。
  const cf = String(req.headers['cf-connecting-ip'] || '').trim();
  if (!ipNoted) { ipNoted = true; console.log('来源地址：' + (cf ? '用 CF-Connecting-IP' : process.env.RENDER ? '没有 CF-Connecting-IP，按来源地址的限额先不启用' : '用连接地址')); }
  return (cf || (process.env.RENDER ? '' : req.socket.remoteAddress || '')).slice(0, 80);
}
let ipNoted = false;
const shortId = by => String(by).slice(0, 6);
// 后台的在线名单：同一个人的电脑窗口和手机合成一行（不给 IP）
function onlineList() {
  const s = (x, n) => typeof x === 'string' ? x.replace(/[\u0000-\u001f]/g, '').trim().slice(0, n) : '';
  const m = new Map();
  for (const set of rooms.values()) for (const c of set) {
    const p = c.presence || {};
    let o = m.get(c.by);
    if (!o) { o = { who: shortId(c.by), nick: '', pn: '', num: '', st: '', pc: 0, mob: 0, zz: false, out: '', plz: false, since: c.t0 }; m.set(c.by, o); }
    if (c.mob) o.mob++; else o.pc++;
    if (c.t0 < o.since) o.since = c.t0;
    if (!o.nick) o.nick = s(p.nick, 20);
    if (!o.pn) o.pn = s(p.pn, 20);
    if (!o.num && /^\d{8}$/.test(p.num || '')) o.num = p.num;
    if (!c.mob) { if (!o.st) o.st = s(p.st, 30); if (p.zz) o.zz = true; if (p.out) o.out = s(String(p.out), 10); if (p.plz) o.plz = true; }
  }
  return [...m.values()].sort((a, b) => a.since - b.since);
}
const seaRow = (key, v) => ({ key, n: v.n, k: v.k, u: v.u, oldU: v.oldU || undefined, z: v.z || 'm', sleep: v.sleep || undefined, nick: v.nick || '', who: shortId(v.by), t: v.t, p: v.p, s: v.s || 0, rep: v.rep ? v.rep.size : 0, why: v.why, bt: v.bt });
function adminApi(req, res) {
  const json = (code, o) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  if (!ADMIN_KEY) return json(503, { err: '服务器还没设置 ADMIN_KEY' });
  const ip = clientIp(req) || 'shared';
  const f = adminFails.get(ip); if (f && f[0] >= 8 && Date.now() - f[1] < 15 * 60000) return json(429, { err: '密码错太多次了，15 分钟后再试' });
  let body = ''; req.on('data', d => { body += d; if (body.length > 20000) req.destroy(); });
  req.on('end', () => {
    let m = {}; try { m = JSON.parse(body || '{}'); } catch { return json(400, { err: 'bad' }); }
    const a = Buffer.from(String(req.headers['x-admin-key'] || '')), b = Buffer.from(ADMIN_KEY);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      const g = f && Date.now() - f[1] < 15 * 60000 ? f : [0, Date.now()]; g[0]++; adminFails.set(ip, g);
      return json(401, { err: '密码不对' });
    }
    adminFails.delete(ip);
    const key = String(m.key || '');
    if (m.act === 'del') { const v = SEA.get(key); if (v) { SEA.delete(key); SEA_BAN.set(key, { ...v, why: '后台下架', bt: Date.now() }); console.log('后台下架：', v.n); } }
    else if (m.act === 'restore') { const v = SEA_BAN.get(key); if (v) { SEA_BAN.delete(key); SEA.set(key, { ...v, rep: new Set(), why: undefined, bt: undefined }); } }
    else if (m.act === 'ok') { const v = SUBQ.get(key); if (v) { SUBQ.delete(key); SHOP.set(key, { ...v, p: shopP(m.p != null ? { p: m.p } : v), s: 0, t: Date.now() }); const l = SHOP_N.get(v.by) || []; l.push({ n: v.n }); while (l.length > 20) l.shift(); SHOP_N.set(v.by, l); console.log('上架：', v.n); } }
    else if (m.act === 'no') { if (SUBQ.delete(key)) console.log('没通过的投稿删掉了'); }
    else if (m.act === 'gcAdd') { let k = gcKey(m.code); if (k.length < 4) { const CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; k = ''; for (const b of crypto.randomBytes(8)) k += CH[b % 32]; }
      if (!GC.has(k) && GC.size < 500) { GC.set(k, { c: Math.max(1, Math.min(999, m.c | 0 || 20)), max: Math.max(1, Math.min(10000, m.max | 0 || 50)), used: 0, exp: (m.days | 0) > 0 ? Date.now() + Math.min(365, m.days | 0) * 864e5 : 0, note: String(m.note || '').replace(/[\u0000-\u001f]/g, '').slice(0, 40), t: Date.now() }); console.log('后台发了兑换码：', k); } }
    else if (m.act === 'gcDel') { const k = gcKey(m.code); if (GC.delete(k)) for (const k2 of [...GCU.keys()]) if (k2.startsWith(k + ':')) GCU.delete(k2); }
    else if (m.act === 'unkey') { const who = String(m.who || ''); let n = 0; for (const k2 of [...AUTH.keys()]) if (shortId(k2) === who) { AUTH.delete(k2); n++; } console.log('后台清掉了身份钥匙：', n); }
    else if (m.act === 'price') { const v = SHOP.get(key); if (v) SHOP.set(key, { ...v, p: shopP({ p: m.p }) }); }
    else if (m.act === 'off') { const v = SHOP.get(key); if (v) { SHOP.delete(key); console.log('从常驻里下架：', v.n); } }
    else if (m.act === 'purge') { const who = String(m.who || ''); for (const [k2, v] of [...SEA]) if (shortId(v.by) === who) { SEA.delete(k2); SEA_BAN.set(k2, { ...v, why: '后台清掉这个人的', bt: Date.now() }); } }
    let online = 0, mob = 0; for (const set of rooms.values()) for (const c of set) { online++; if (c.mob) mob++; }
    json(200, { who: onlineList(), gc: [...GC].map(([k2, v]) => ({ k: k2, c: v.c, max: v.max, used: v.used | 0, exp: v.exp, note: v.note, t: v.t })).sort((x, y) => y.t - x.t), online, mob, ai: !!AI_KEY, sub: [...SUBQ].map(([k2, v]) => seaRow(k2, v)).sort((x, y) => x.t - y.t), shop: [...SHOP].map(([k2, v]) => seaRow(k2, v)).sort((x, y) => y.t - x.t), sea: [...SEA].map(([k2, v]) => seaRow(k2, v)).sort((x, y) => y.t - x.t), ban: [...SEA_BAN].map(([k2, v]) => seaRow(k2, v)).sort((x, y) => (y.bt || 0) - (x.bt || 0)) });
  });
}
const fileOr = f => { try { return fs.readFileSync(path.join(__dirname, f)); } catch { return null; } };
const server = http.createServer((req, res) => {
  const p = (req.url || '/').split(/[?#]/)[0];
  const out = (type, body, cache) => { res.writeHead(200, { 'content-type': type, 'cache-control': cache || 'no-cache' }); res.end(body); };
  if (p === '/m' || p === '/m/') {
    const b = fileOr('mobile.html');
    if (b) {
      const q = cleanQ((req.url || '').split('?')[1]?.split('#')[0]);
      const html = q ? b.toString('utf8').replace('href="/manifest.webmanifest"', 'href="/manifest.webmanifest?h=' + encodeURIComponent(q) + '"') : b;
      res.setHeader('referrer-policy', 'no-referrer');
      return out('text/html; charset=utf-8', html, 'no-store');
    }
  }
  if (p === '/manifest.webmanifest') { let h = ''; try { h = new URL(req.url, 'http://x').searchParams.get('h') || ''; } catch {} return out('application/manifest+json', manifestFor(h), 'no-store'); }
  if (p === '/sw.js') return out('text/javascript', SW);
  if (p === '/push/key') return out('text/plain', VAPID.pubB64, 'max-age=3600');
  // 安装包版自动更新：最新页面放在 lite/ 里（manifest 带签名，安装包自己验）
  if (p === '/lite/manifest.json' || p === '/lite/app.json' || p === '/lite/app-mac.json' || p === '/lite/index.html' || p === '/lite/shim.js') {
    let body; try { body = fs.readFileSync(path.join(__dirname, 'lite', p.slice(6))); } catch { res.writeHead(404); return res.end(); }
    return out(p.endsWith('.json') ? 'application/json; charset=utf-8' : p.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8', body, 'no-cache');
  }
  if (p === '/icon.png') { const b = fileOr('icon.png'); if (b) return out('image/png', b, 'max-age=86400'); }
  if (/^\/shots\/[a-z]+\.jpg$/.test(p)) { const b = fileOr(p.slice(1)); if (b) return out('image/jpeg', b, 'max-age=86400'); }
  if (p === '/download' || p === '/download/') { const b = fileOr('download.html'); if (b) return out('text/html; charset=utf-8', b, 'max-age=300'); }
  if (p === '/tip' || p === '/tip/') { const b = fileOr('tip.html'); if (b) return out('text/html; charset=utf-8', b, 'max-age=300'); }
  if (p === '/tip.json') { let b = '{}'; try { b = fs.readFileSync(path.join(__dirname, 'tip.json')); } catch {} return out('application/json; charset=utf-8', b, 'no-cache'); }
  if (p === '/privacy' || p === '/privacy/') { const b = fileOr('privacy.html'); if (b) return out('text/html; charset=utf-8', b, 'max-age=300'); }
  if (p === '/admin') { const b = fileOr('admin.html'); if (b) return out('text/html; charset=utf-8', b); }
  if (p === '/admin/api' && req.method === 'POST') return adminApi(req, res);
  if (p !== '/') { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('没有这个页面'); }
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' });
  res.end('小钳 服务器在线 🦀  在线人数：' + wss.clients.size + (AI_KEY ? '  ·  AI 已打开' : '') + (fileOr('mobile.html') ? '  ·  手机版：/m' : ''));
});
const wss = new WebSocketServer({ server, maxPayload: 4 * 1024 * 1024 });

const rooms = new Map(); // room -> Set<client>
// 离线信箱：收件人 ID -> [{from,text,mid,at}]，存 7 天
const MAIL = new PMap('mail'), mailRate = new Map(), mailIpRate = new Map(), MAIL_TTL = 7 * 864e5;
function mailFor(to) { const l = (MAIL.get(to) || []).filter(x => Date.now() - x.at < MAIL_TTL); if (l.length) MAIL.set(to, l); else MAIL.delete(to); return l; }
const info = c => ({ peer: c.peer, by: c.by, presence: c.presence });
function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }
// 大厅：所有人在一起。还没更新的老版本还带着以前的群号，只认自己群号的消息和成员——
// 发给它们时把群号改成它们自己的，这样不用更新也能看到所有人、收到大厅消息
function lobbyFix(obj, rc) {
  const g = rc.presence && typeof rc.presence.grp === 'string' ? rc.presence.grp : '';
  if (!g && !(rc.presence && rc.presence.gc === false)) return null;
  if (obj.t === 'msg') return obj.topic === 'gchat' && obj.data && typeof obj.data === 'object' ? { ...obj, data: { ...obj.data, g } } : null;
  if (obj.t !== 'peers' && obj.t !== 'welcome') return null;
  const fx = l => Array.isArray(l) ? l.map(p => p && p.presence && typeof p.presence === 'object' ? { ...p, presence: { ...p.presence, grp: g, gc: true } } : p) : l;
  return { ...obj, joined: fx(obj.joined), updated: fx(obj.updated), peers: fx(obj.peers) };
}
function toRoom(room, obj, except) {
  const s = JSON.stringify(obj);
  for (const c of rooms.get(room) || []) if (c !== except && c.ws.readyState === 1) { const f = lobbyFix(obj, c); c.ws.send(f ? JSON.stringify(f) : s); }
}

wss.on('connection', (ws, req) => {
  const u = new URL(req.url, 'http://x');
  const room = (u.searchParams.get('room') || 'clawd').replace(/[^\w-]/g, '').slice(0, 32) || 'clawd';
  const by = (u.searchParams.get('uid') || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
  if (by.length < 8) { ws.close(4000, 'bad uid'); return; }
  if (!dbReady) { ws.close(1013, 'starting'); return; } // 数据库还没读完，不知道谁有钥匙，先别放人进来
  {
    const k = (u.searchParams.get('k') || '').replace(/[^a-z0-9]/gi, '').slice(0, 64);
    const kh = k.length >= 16 ? crypto.createHash('sha256').update(by + ':' + k).digest('hex') : '';
    const ah = AUTH.get(by);
    if (ah) { if (!kh || !crypto.timingSafeEqual(Buffer.from(ah), Buffer.from(kh))) { ws.close(4001, 'bad key'); return; } }
    else if (kh) AUTH.set(by, kh);
  }
  if (!FIRST.has(by)) FIRST.set(by, Date.now());
  const c = { ws, room, by, ip: clientIp(req), peer: crypto.randomBytes(6).toString('hex'), t0: Date.now(), presence: {}, mob: u.searchParams.get('mob') === '1', alive: true, bucket: 40, last: Date.now() };
  // 手机网页连进来：一开始就标好「在手机上」，朋友家的螃蟹不会把它当成来串门的
  if (c.mob) c.presence = { mob: 1, vis: false };
  if (!rooms.has(room)) rooms.set(room, new Set());
  rooms.get(room).add(c);
  send(ws, { t: 'welcome', persist: PERSIST, ai: !!AI_KEY, peer: c.peer, peers: [...rooms.get(room)].map(info) });
  toRoom(room, { t: 'peers', joined: [info(c)] }, c);

  ws.on('error', err => console.warn('连接出错：', err.message));
  ws.on('pong', () => { c.alive = true; });
  ws.on('message', raw => {
    // 大消息按字节计费，避免多色作品放大广播流量。
    const now = Date.now();
    c.bucket = Math.min(40, c.bucket + (now - c.last) / 125); c.last = now;
    const cost = Math.max(1, Math.ceil(raw.length / (128 * 1024)));
    if (c.bucket < cost) return; c.bucket -= cost;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'presence') {
      if (!m.data || typeof m.data !== 'object' || JSON.stringify(m.data).length > 1500000) return;
      if (m.data.offline) { rooms.get(room)?.delete(c); toRoom(room, { t: 'peers', left: [c.peer] }); try { c.ws.close(1000, 'offline'); } catch {} return; }
      c.presence = c.mob ? { ...m.data, mob: 1, vis: false } : m.data;
      toRoom(room, { t: 'peers', updated: [info(c)] });
    } else if (m.t === 'emit') {
      if (!TOPICS.has(m.topic) || JSON.stringify(m.data || null).length > 1500000) return;
      const out = { t: 'msg', topic: m.topic, data: m.data, peer: c.peer, by: c.by };
      const to = m.data && typeof m.data.to === 'string' && m.data.to !== '*' ? m.data.to : '';
      if (!to) {
        // 大厅所有人都在一起：每人 30 秒最多 12 条，刷屏的多出来的直接丢掉
        if (m.topic === 'gchat') { const now = Date.now(), k = c.by || c.peer; let r = gRate.get(k); if (!r || now - r.t > 30000) { r = { t: now, n: 0 }; gRate.set(k, r); } if (++r.n > 12) return; }
        toRoom(room, out); return;
      }
      // 私信（小纸条、敲门、加好友、猜拳…）只发给收件人那个人（包括 TA 的手机），不再全房间广播
      const set = rooms.get(room) || new Set();
      let target = null; for (const x of set) if (x.peer === to) { target = x; break; }
      if (!target) return;
      const s = JSON.stringify(out);
      for (const x of set) if (x.by === target.by && x.ws.readyState === 1) x.ws.send(s);
    } else if (m.t === 'ai') {
      if (!AI_KEY) return send(ws, { t: 'res', id: m.id, ok: false, err: 'noai' });
      if (c.aiBusy) return send(ws, { t: 'res', id: m.id, ok: false, err: 'busy' });
      const today = new Date().toDateString(); if (today !== aiDay) { aiDay = today; aiUse.clear(); aiIpUse.clear(); }
      const used = aiUse.get(by) || 0; if (used >= AI_DAILY) return send(ws, { t: 'res', id: m.id, ok: false, err: 'limit' });
      const ipUsed = aiIpUse.get(c.ip) || 0; if (c.ip && ipUsed >= AI_IP_DAILY) return send(ws, { t: 'res', id: m.id, ok: false, err: 'limit' });
      let msgs = typeof m.msgs === 'string' ? [{ role: 'user', content: m.msgs }] : Array.isArray(m.msgs) ? m.msgs : null;
      if (!msgs || !msgs.length) return send(ws, { t: 'res', id: m.id, ok: false, err: 'bad' });
      msgs = msgs.slice(-20).map(x => ({ role: x && x.role === 'assistant' ? 'assistant' : 'user', content: String((x && x.content) || '').slice(0, 6000) }));
      aiUse.set(by, used + 1); if (c.ip) aiIpUse.set(c.ip, ipUsed + 1); c.aiBusy = true;
      askAI(msgs).then(text => send(ws, { t: 'res', id: m.id, ok: true, text }))
        .catch(e => { console.log('AI 出错：', e.message); send(ws, { t: 'res', id: m.id, ok: false, err: 'ai', msg: String(e.message || e).slice(0, 200) }); })
        .finally(() => { c.aiBusy = false; });
    } else if (m.t === 'seaPut') {
      const k = String(m.k || ''), u = String(m.u || ''), n = String(m.n || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 12);
      if (!itemOK(k, u) || !itemMetaOK(k, m)) return send(ws, { t: 'res', id: m.id, ok: false, err: 'bad' });
      if (BAD.test(n.replace(/\s/g, ''))) return send(ws, { t: 'res', id: m.id, ok: false, err: 'name' });
      const key = seaKey(k, u);
      if (SEA_BAN.has(key)) return send(ws, { t: 'res', id: m.id, ok: false, err: 'banned' });
      if (!SEA.has(key)) {
        const mine = [...SEA.entries()].filter(([, v]) => v.by === by);
        if (mine.length >= 5) SEA.delete(mine.sort((a, b) => a[1].t - b[1].t)[0][0]);
        if (SEA.size >= 3000) SEA.delete(SEA.keys().next().value);
        const nick = String((c.presence && c.presence.nick) || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20);
        SEA.set(key, { n: n || (k === 'e' ? '无名表情包' : '无名装扮'), k, u, z: m.z || 'm', sleep: m.sleep, by, nick, rep: new Set(), t: Date.now() });
      }
      send(ws, { t: 'res', id: m.id, ok: true, key });
    } else if (m.t === 'seaGet') {
      const list = [...SEA.entries()].filter(([, v]) => v.by !== by && (v.k !== 'e' || m.e)); // 老版本认不得表情包，不给它
      if (!list.length) return send(ws, { t: 'res', id: m.id, ok: true, it: null });
      const [key, v] = list[Math.floor(Math.random() * list.length)];
      send(ws, { t: 'res', id: m.id, ok: true, it: { key, n: v.n, k: v.k, u: v.u, z: v.z || 'm', sleep: v.sleep } });
    } else if (m.t === 'seaRep') {
      const key = String(m.key || ''); const v = SEA.get(key);
      if (v && v.by !== by) { v.rep.add(by); dirty('sea', key); if (v.rep.size >= 2) { SEA.delete(key); SEA_BAN.set(key, { ...v, why: '被举报', bt: Date.now() }); console.log('漂流瓶下架：', v.n); } }
      send(ws, { t: 'res', id: m.id, ok: true });
    } else if (m.t === 'seaDel') {
      const k = String(m.k || ''), u = String(m.u || ''); const key = seaKey(k, u); const v = SEA.get(key);
      if (v && v.by === by) SEA.delete(key);
      send(ws, { t: 'res', id: m.id, ok: true });
    } else if (m.t === 'itemFitGet') {
      const k = String(m.k || ''), u = String(m.u || '');
      if (!FIT_K.has(k) || !itemOK(k, u)) return send(ws, { t: 'res', id: m.id, ok: false, err: 'bad' });
      const v = ITEM_FIT.get(seaKey(k, u)), published = [...SHOP.values(), ...SUBQ.values(), ...SEA.values()].find(x => x.k === k && x.u === u);
      send(ws, { t: 'res', id: m.id, ok: true, fit: v?.fit || null, editable: v ? v.by === by : !published || published.by === by });
    } else if (m.t === 'itemFitSet') {
      const no = err => send(ws, { t: 'res', id: m.id, ok: false, err });
      const k = String(m.k || ''), u = String(m.u || ''), fit = cleanFit(m.fit);
      if (!by || !FIT_K.has(k) || !itemOK(k, u) || !fit) return no('bad');
      const key = seaKey(k, u), current = ITEM_FIT.get(key);
      const published = [...SHOP.values(), ...SUBQ.values(), ...SEA.values()].find(v => v.k === k && v.u === u);
      if ((current && current.by !== by) || (published && published.by !== by)) return no('owner');
      if (!current && ITEM_FIT.size >= 20000) return no('full');
      const t = Date.now(); ITEM_FIT.set(key, { by, fit, t });
      const data = { k, u, fit, t };
      for (const client of wss.clients) send(client, { t: 'msg', topic: 'itemFit', data });
      send(ws, { t: 'res', id: m.id, ok: true, fit });
    } else if (m.t === 'btlPut' || m.t === 'btlGet' || m.t === 'btlRe' || m.t === 'btlMine' || m.t === 'btlRep') {
      const no = err => send(ws, { t: 'res', id: m.id, ok: false, err });
      if (c.mob) return no('bad');
      const day = new Date().toDateString(); const r0 = btlRate.get(by); const rr = r0 && r0.d === day ? r0 : { d: day, put: 0, get: 0, re: 0 }; btlRate.set(by, rr);
      const nick = String((c.presence && c.presence.nick) || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20);
      if (m.t === 'btlPut') {
        const text = btlTxt(m.text), g = m.gift || {}; let gift = null;
        if (Number.isInteger(g.sh) && g.sh >= 1 && g.sh <= 50) gift = { sh: g.sh };
        else if (itemOK(String(g.k), String(g.u)) && itemMetaOK(String(g.k), g) && /[^.]/.test(g.u)) { const n = btlName(g.n); if (BAD.test(n.replace(/\s/g, ''))) return no('word'); gift = { k: g.k, u: g.u, z: g.z || 'm', sleep: g.sleep, n: n || '无名装扮' }; }
        if (!text || !gift) return no('bad');
        if (BAD.test(text.replace(/\s/g, ''))) return no('word');
        if (((BTL_REP.get(by) || {}).r || []).length >= 2) return no('banned');
        if (rr.put >= 10) return no('limit'); rr.put++;
        const id = crypto.randomBytes(6).toString('hex');
        const to = okBy(m.to) && m.to !== by ? m.to : undefined, fast = m.fast ? 1 : undefined;
        BTL.set(id, { by, nick, pn: btlName(m.pn), text, gift, to, fast, t: Date.now() });
        while (BTL.size > 5000) BTL.delete(BTL.keys().next().value);
        return send(ws, { t: 'res', id: m.id, ok: true, bid: id });
      }
      if (m.t === 'btlGet') {
        if (rr.get >= 10) return no('limit');
        // 先捞写给我的，再捞加急的，最后随便捞；写给别人的我捞不到
        const all = [...BTL.entries()].filter(([, v]) => v.by !== by && (!v.to || v.to === by)), forMe = all.filter(([, v]) => v.to === by), fast = all.filter(([, v]) => v.fast);
        const list = forMe.length ? forMe : fast.length ? fast : all;
        if (!list.length) return send(ws, { t: 'res', id: m.id, ok: true, it: null });
        rr.get++;
        const [id, v] = list[Math.floor(Math.random() * list.length)]; BTL.delete(id);
        BTL_P.set(id, { by: v.by, f: by, t: Date.now() }); while (BTL_P.size > 20000) BTL_P.delete(BTL_P.keys().next().value);
        return send(ws, { t: 'res', id: m.id, ok: true, it: { id, text: v.text, gift: v.gift, nick: v.nick, pn: v.pn, t: v.t, to: v.to ? 1 : undefined } });
      }
      const bid = String(m.bid || '').replace(/[^a-f0-9]/g, '').slice(0, 12);
      if (m.t === 'btlRe') {
        const text = btlTxt(m.text), pk = BTL_P.get(bid);
        if (!pk || pk.f !== by || pk.re || !text) return no('bad');
        if (BAD.test(text.replace(/\s/g, ''))) return no('word');
        if (rr.re >= 30) return no('limit'); rr.re++;
        pk.re = 1; BTL_P.set(bid, pk);
        const l = BTL_R.get(pk.by) || []; l.push({ bid, text, nick, pn: btlName(m.pn), at: Date.now() }); while (l.length > 30) l.shift(); BTL_R.set(pk.by, l);
        return send(ws, { t: 'res', id: m.id, ok: true });
      }
      if (m.t === 'btlMine') {
        const l = BTL_R.get(by) || []; if (l.length) BTL_R.delete(by);
        return send(ws, { t: 'res', id: m.id, ok: true, l, n: [...BTL.values()].filter(v => v.by === by).length });
      }
      // btlRep：捞到的人举报；被 2 个不同的人举报，这个人就不能再扔瓶子
      const pk = BTL_P.get(bid);
      if (pk && pk.f === by && !pk.rep) { pk.rep = 1; BTL_P.set(bid, pk); const b = BTL_REP.get(pk.by) || { r: [] }; if (!b.r.includes(by)) { b.r.push(by); BTL_REP.set(pk.by, b); console.log('漂流瓶被举报：', shortId(pk.by), b.r.length); } }
      send(ws, { t: 'res', id: m.id, ok: true });
    } else if (m.t === 'shopList') {
      const n = (by && SHOP_N.get(by)) || []; if (n.length) SHOP_N.delete(by);
      const e = (by && SHOP_E.get(by)) || null; if (e) SHOP_E.delete(by);
      const o = (by && SHOP_O.get(by)) || [];
      send(ws, { t: 'res', id: m.id, ok: true, l: [...SHOP].map(([id, v]) => ({ id, n: v.n, k: v.k, u: v.u, oldU: v.oldU || undefined, z: v.z || 'm', sleep: v.sleep, a: v.nick || '', p: shopP(v), m: !!by && v.by === by })), n, o, e, king: shopKing() });
    } else if (m.t === 'refMy') {
      if (!by || c.mob) return send(ws, { t: 'res', id: m.id, ok: false, err: 'bad' });
      let k = REFM.get(by);
      if (!k) { const CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; for (let i = 0; i < 20 && (!k || REFK.has(k)); i++) { k = ''; for (const b of crypto.randomBytes(6)) k += CH[b % 32]; } REFM.set(by, k); REFK.set(k, by); }
      const u2 = REFU.get(by), n2 = REFN.get(by) || {};
      send(ws, { t: 'res', id: m.id, ok: true, code: k, used: !!u2, can: !u2 && Date.now() - (FIRST.get(by) || 0) < 7 * 864e5, n: n2.n | 0, c: REF_C });
    } else if (m.t === 'refUse') {
      const no = err => send(ws, { t: 'res', id: m.id, ok: false, err });
      if (!by || c.mob) return no('bad');
      const now = Date.now(), r = gcRate.get(by) || { t: now, n: 0 }; if (now - r.t > 600000) { r.t = now; r.n = 0; } r.n++; gcRate.set(by, r); if (r.n > 20) return no('slow');
      const k = String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), from = REFK.get(k);
      if (!from) return no('none'); if (from === by) return no('mine');
      if (REFU.get(by)) return no('used');
      if (now - (FIRST.get(by) || 0) > 7 * 864e5) return no('old');
      const wk = weekId(), rn = REFN.get(from) || { n: 0, w: wk, wn: 0 }; if (rn.w !== wk) { rn.w = wk; rn.wn = 0; }
      const nick = String((c.presence && c.presence.nick) || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20);
      REFU.set(by, { from, t: now });
      if (rn.wn < REF_WEEK) { rn.wn++; rn.n++; REFN.set(from, rn); giftPush(from, { f: nick, c: REF_C, r: 1 }); for (const set of rooms.values()) for (const x of set) if (x.by === from) send(x.ws, { t: 'msg', topic: 'poke', data: { to: x.peer, gf: 1 }, peer: c.peer, by: c.by }); }
      console.log('推荐码被用了：', k);
      let fp = ''; for (const set of rooms.values()) for (const x of set) if (x.by === from && !x.mob) fp = x.peer;
      send(ws, { t: 'res', id: m.id, ok: true, c: REF_C, from, peer: fp });
    } else if (m.t === 'gcode') {
      const no = err => send(ws, { t: 'res', id: m.id, ok: false, err });
      if (!by) return no('bad');
      const now = Date.now(), r = gcRate.get(by) || { t: now, n: 0 }; if (now - r.t > 600000) { r.t = now; r.n = 0; } r.n++; gcRate.set(by, r); if (r.n > 20) return no('slow');
      const k = gcKey(m.code), v = k.length >= 4 && GC.get(k); if (!v) return no('none');
      if (v.exp && now > v.exp) return no('old');
      if (GCU.get(k + ':' + by)) return no('used');
      if ((v.used | 0) >= v.max) return no('full');
      GCU.set(k + ':' + by, now); GC.set(k, { ...v, used: (v.used | 0) + 1 }); console.log('官方兑换码被用了：', k, (v.used | 0) + 1, '/', v.max);
      send(ws, { t: 'res', id: m.id, ok: true, c: v.c | 0, note: v.note || '' });
    } else if (m.t === 'shopTip' || m.t === 'gift') {
      // 打赏作者 / 给朋友送贝壳：贝壳在送的人电脑上扣，服务器记给对方，对方上线领
      const no = err => send(ws, { t: 'res', id: m.id, ok: false, err });
      if (c.mob || !by) return no('bad');
      const cc = Number(m.c); if (!Number.isSafeInteger(cc) || cc < 1) return no('bad');
      const nick = String((c.presence && c.presence.nick) || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20);
      if (m.t === 'shopTip') {
        const v = SHOP.get(String(m.id2 || '')); if (!v) return no('gone'); if (v.by === by) return no('mine');
        const e = SHOP_E.get(v.by) || { c: 0, l: [] }; e.c = (Number.isSafeInteger(e.c) ? e.c : 0) + cc; e.l.push({ n: v.n, b: nick, p: cc, tip: 1 }); while (e.l.length > 20) e.l.shift(); SHOP_E.set(v.by, e); addEarn(v.by, v.nick, cc);
        console.log('打赏作者：', v.n, cc);
      } else {
        const to = String(m.to || ''); if (!okBy(to) || to === by) return no('bad');
        giftPush(to, { f: nick, c: cc }); console.log('送贝壳：', cc);
      }
      send(ws, { t: 'res', id: m.id, ok: true });
    } else if (m.t === 'giftObj') {
      // 送朋友东西：自己画的 / 捡到的装扮、表情包（送一份），或者家具（送的人电脑上扣掉）。商店里别人上架的不能白送，要去商店买下送
      const no = err => send(ws, { t: 'res', id: m.id, ok: false, err });
      if (c.mob || !by) return no('bad');
      const to = String(m.to || ''); if (!okBy(to) || to === by) return no('bad');
      const nick = String((c.presence && c.presence.nick) || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20);
      let o;
      if (m.fi != null) {
        const fi = String(m.fi); if (!/^[a-z0-9_]{1,16}$/i.test(fi)) return no('bad');
        o = { fi, c: Math.max(1, Math.min(9, m.c | 0 || 1)) };
      } else {
        const k = String(m.k || ''), u = String(m.u || ''), n = String(m.n || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 12);
        if (!itemOK(k, u) || !itemMetaOK(k, m)) return no('bad');
        for (const v of SHOP.values()) if (v.k === k && v.u === u && v.by !== by) return no('shop');
        o = { k, u, z: m.z || 'm', sleep: m.sleep, n };
      }
      giftPush(to, { f: nick, o }); console.log('送朋友东西：', o.fi || o.k);
      send(ws, { t: 'res', id: m.id, ok: true });
    } else if (m.t === 'giftGet') {
      // 老版本认不得 o（送的装扮 / 家具 / 表情包）：不给它，留着等它更新
      const all = (by && GIFT.get(by)) || [], l = m.o ? all : all.filter(x => !x.o), keep = m.o ? [] : all.filter(x => x.o);
      if (all.length) { if (keep.length) GIFT.set(by, keep); else GIFT.delete(by); }
      send(ws, { t: 'res', id: m.id, ok: true, l });
    } else if (m.t === 'shopRank') {
      const top = o => Object.entries(o || {}).sort((a, b) => b[1].c - a[1].c).slice(0, 10).map(([k, v]) => ({ nick: v.nick || '', c: v.c, me: k === by, by: k }));
      send(ws, { t: 'res', id: m.id, ok: true, l: top(SHOP_W.get(weekId())), last: top(SHOP_W.get(String(+weekId() - 1))).slice(0, 1), king: shopKing() });
    } else if (m.t === 'shopPrice') {
      // 作者给自己上架的装扮改价
      const v = SHOP.get(String(m.id2 || ''));
      if (c.mob || !by || !v || v.by !== by) return send(ws, { t: 'res', id: m.id, ok: false, err: 'bad' });
      const p = shopP({ p: m.p }); SHOP.set(String(m.id2), { ...v, p }); send(ws, { t: 'res', id: m.id, ok: true, p });
    } else if (m.t === 'shopEdit') {
      const no = err => send(ws, { t: 'res', id: m.id, ok: false, err });
      if (c.mob || !by) return no('bad');
      const oldK=String(m.oldK||''),oldU=String(m.oldU||''),k=String(m.k||''),u=String(m.u||''),n=btlName(m.n);
      if (!itemOK(oldK,oldU)||!itemOK(k,u)||!itemMetaOK(k,m)||!n||BAD.test(n.replace(/\s/g,''))) return no('bad');
      const oldKey=seaKey(oldK,oldU);
      const listed=SHOP.get(oldKey),pending=SUBQ.get(oldKey),v=listed||pending;
      if(!v||v.by!==by)return no('bad');
      const nv={...v,n,k,u,z:m.z||'m',sleep:m.sleep,oldU:oldU,t:Date.now()};
      if(listed)SHOP.set(oldKey,nv);else SUBQ.set(oldKey,nv);
      toRoom(room,{t:'msg',topic:'shopEdit',data:{id:oldKey,n,k,u,oldK,oldU,z:m.z||'m',sleep:m.sleep||''}},c);
      send(ws,{t:'res',id:m.id,ok:true,id2:oldKey});
    } else if (m.t === 'shopWithdraw') {
      const no = err => send(ws, { t: 'res', id: m.id, ok: false, err });
      if (c.mob || !by) return no('bad');
      const k = String(m.k || ''), u = String(m.u || '');
      if (!itemOK(k, u) || !itemMetaOK(k, m)) return no('bad');
      const key = seaKey(k, u), listed = SHOP.get(key), pending = SUBQ.get(key);
      if ((listed && listed.by !== by) || (pending && pending.by !== by)) return no('bad');
      if (!listed && !pending) return no('gone');
      if (listed) SHOP.delete(key);
      if (pending) SUBQ.delete(key);
      console.log(listed ? '作者下架：' : '作者撤回：', (listed || pending).n);
      send(ws, { t: 'res', id: m.id, ok: true, where: listed ? 'shop' : 'pending' });
    } else if (m.t === 'shopBuy') {
      // 买断：记到买家名下（永久），贝壳记给作者，作者上线就领到。贝壳本身在各自电脑上，买家那边扣
      const no = err => send(ws, { t: 'res', id: m.id, ok: false, err });
      if (c.mob || !by) return no('bad');
      const id = String(m.id2 || ''), v = SHOP.get(id); if (!v) return no('gone');
      const tgt = m.for == null ? by : String(m.for); if (!okBy(tgt) || (tgt !== by && v.k === 'e')) return no('bad');
      if (v.by === tgt) return no(tgt === by ? 'mine' : 'theirs');
      const o = SHOP_O.get(tgt) || []; if (o.includes(id)) return tgt === by ? send(ws, { t: 'res', id: m.id, ok: true, p: 0 }) : no('has');
      const day = new Date().toDateString(), r0 = buyRate.get(by), rr = r0 && r0.d === day ? r0 : { d: day, n: 0 }; buyRate.set(by, rr);
      if (tgt === by) { if (rr.n >= 30) return no('limit'); rr.n++; }
      const p = shopP(v); o.push(id); while (o.length > 500) o.shift(); SHOP_O.set(tgt, o);
      SHOP.set(id, { ...v, s: (v.s || 0) + 1 });
      const nick = String((c.presence && c.presence.nick) || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20);
      const e = SHOP_E.get(v.by) || { c: 0, l: [] }; e.c = (Number.isSafeInteger(e.c) ? e.c : 0) + p; e.l.push({ n: v.n, b: nick, p, g: tgt !== by ? 1 : undefined }); while (e.l.length > 20) e.l.shift(); SHOP_E.set(v.by, e); addEarn(v.by, v.nick, p);
      if (tgt !== by) giftPush(tgt, { f: nick, n: v.n, k: v.k, z: v.z || 'm', sleep: v.sleep });
      console.log('商店卖出：', v.n, p);
      send(ws, { t: 'res', id: m.id, ok: true, p });
    } else if (m.t === 'shopSub') {
      const no = err => send(ws, { t: 'res', id: m.id, ok: false, err });
      if (c.mob || !by) return no('bad');
      const k = String(m.k || ''), u = String(m.u || ''), n = btlName(m.n);
      if (!itemOK(k, u) || !itemMetaOK(k, m)) return no('bad');
      if (!n || BAD.test(n.replace(/\s/g, ''))) return no('word');
      const key = seaKey(k, u); if (SHOP.has(key)) return no('dup'); if (SUBQ.has(key)) return no('wait');
      if (SUBQ.size >= 300) return no('full');
      const nick = String((c.presence && c.presence.nick) || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20);
      SUBQ.set(key, { n, k, u, z: m.z || 'm', sleep: m.sleep, by, nick, p: shopP({ p: m.p }), t: Date.now() }); console.log('新投稿：', n);
      send(ws, { t: 'res', id: m.id, ok: true });
    } else if (m.t === 'pushReg') {
      // 手机登记推送：返回加密后的推送地址，同时记在内存里方便电脑来取
      const s = m.sub; if (!c.mob || !s || !okSub(s)) return send(ws, { t: 'res', id: m.id, ok: false, err: 'bad' });
      const tok = makeTok(by, s); PUSH_MINE.set(by, tok);
      send(ws, { t: 'res', id: m.id, ok: true, tok });
    } else if (m.t === 'pushMine') {
      // 电脑来取自己手机的推送地址
      send(ws, { t: 'res', id: m.id, ok: true, tok: PUSH_MINE.get(by) || null });
    } else if (m.t === 'pushTo') {
      // 请服务器给某人的手机推一条：to 是对方 ID，tok 是对方的推送地址
      const to = String(m.to || ''), o = readTok(m.tok || PUSH_MINE.get(to));
      if (!o || o.b !== to) return send(ws, { t: 'res', id: m.id, ok: false, err: 'notok' });
      if (m.ifAway) { for (const x of rooms.get(room) || []) if (x.by === to && !x.mob && !(x.presence && x.presence.zz)) return send(ws, { t: 'res', id: m.id, ok: true, skip: 'here' }); }
      const now2 = Date.now(); const r0 = pushRate.get(by); const r = r0 && now2 - r0[1] < 3600e3 ? r0 : [0, now2]; r[0]++; pushRate.set(by, r);
      const ri0 = pushIpRate.get(c.ip); const ri = ri0 && now2 - ri0[1] < 3600e3 ? ri0 : [0, now2]; ri[0]++; pushIpRate.set(c.ip, ri);
      if (r[0] > 60 || (c.ip && ri[0] > 120)) return send(ws, { t: 'res', id: m.id, ok: false, err: 'limit' });
      const clip = (v, n) => String(v || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, n);
      const msg = { title: clip(m.title, 60) || '小钳 🦀', body: clip(m.body, 300), tag: clip(m.tag, 40) || undefined };
      webPush(o, msg).then(st => {
        if (st === 404 || st === 410) { if (PUSH_MINE.get(to) === m.tok) PUSH_MINE.delete(to); return send(ws, { t: 'res', id: m.id, ok: false, err: 'gone' }); }
        send(ws, st >= 200 && st < 300 ? { t: 'res', id: m.id, ok: true } : { t: 'res', id: m.id, ok: false, err: 'push', st });
      }).catch(e => { console.log('推送出错：', e.message); send(ws, { t: 'res', id: m.id, ok: false, err: 'push' }); });
    } else if (m.t === 'mailPut') {
      // 好友不在线：私聊先存进信箱，TA 的电脑连上来会来取（只在内存里；发送方电脑也留着一份，看到对方上线会补发）
      const to = String(m.to || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
      const text = String(m.text || '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, 300);
      const mid = String(m.mid || '').replace(/[^\w-]/g, '').slice(0, 24);
      if (to.length < 8 || to === by || !text.trim() || !mid) return send(ws, { t: 'res', id: m.id, ok: false, err: 'bad' });
      const now3 = Date.now(); const q0 = mailRate.get(by); const q = q0 && now3 - q0[1] < 3600e3 ? q0 : [0, now3]; q[0]++; mailRate.set(by, q);
      const qi0 = mailIpRate.get(c.ip); const qi = qi0 && now3 - qi0[1] < 3600e3 ? qi0 : [0, now3]; qi[0]++; mailIpRate.set(c.ip, qi);
      if (q[0] > 120 || (c.ip && qi[0] > 240)) return send(ws, { t: 'res', id: m.id, ok: false, err: 'limit' });
      const l = mailFor(to);
      const e = m.e && typeof m.e === 'object' && typeof m.e.u === 'string' && SEA_U.test(m.e.u) ? { u: m.e.u, l: String(m.e.l || '').replace(/[\u0000-\u001f]/g, '').slice(0, 4), p: String(m.e.p || '').replace(/[\u0000-\u001f]/g, '').slice(0, 12) } : undefined; // 表情包贴纸
      if (!l.some(x => x.mid === mid && x.from === by)) { l.push({ from: by, text, mid, at: now3, e }); while (l.length > 50) l.shift(); MAIL.set(to, l); }
      while (MAIL.size > 5000) MAIL.delete(MAIL.keys().next().value);
      send(ws, { t: 'res', id: m.id, ok: true });
    } else if (m.t === 'mailGet') {
      if (c.mob) return send(ws, { t: 'res', id: m.id, ok: true, mail: [] });
      const l = mailFor(by); MAIL.delete(by);
      send(ws, { t: 'res', id: m.id, ok: true, mail: l });
    } else if (m.t === 'codeGet') {
      const k = String(m.code || '').toUpperCase();
      send(ws, { t: 'res', id: m.id, ok: true, val: codes[k] || null });
    } else if (m.t === 'codeSet') {
      if (!PERSIST) return send(ws, { t: 'res', id: m.id, ok: false, err: 'nopersist' });
      const k = String(m.code || '').toUpperCase();
      const v = m.val;
      if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(k) || !v || typeof v.u !== 'string' || !itemOK(String(v.k || 'u'), v.u) || !itemMetaOK(String(v.k || 'u'), v)) return send(ws, { t: 'res', id: m.id, ok: false, err: 'bad' });
      if (codes[k]) return send(ws, { t: 'res', id: m.id, ok: false, err: 'exists' });
      if (Object.keys(codes).length >= MAX_CODES) return send(ws, { t: 'res', id: m.id, ok: false, err: 'full' });
      codes[k] = { n: String(v.n || '').slice(0, 24), u: v.u, k: String(v.k || 'u').slice(0, 2), z: v.z || 'm', sleep: v.sleep, by: String(v.by || '').slice(0, 24), t: Date.now() };
      saveCodes(); dirty('codes', k);
      send(ws, { t: 'res', id: m.id, ok: true });
    }
  });
  ws.on('close', () => {
    rooms.get(room)?.delete(c);
    toRoom(room, { t: 'peers', left: [c.peer] });
  });
});

// 心跳：掉线的连接清理掉
setInterval(() => {
  for (const set of rooms.values()) for (const c of set) {
    if (!c.alive) { c.ws.terminate(); continue; }
    c.alive = false; try { c.ws.ping(); } catch {}
  }
}, 15000);

// 每小时清一次按来源地址（IP）的限额记录：过期的删掉，隐私政策里写了 IP 最多留一天
setInterval(() => {
  const now = Date.now();
  for (const m of [pushRate, pushIpRate, mailRate, mailIpRate]) for (const [k, v] of m) if (now - v[1] >= 3600e3) m.delete(k);
  for (const [k, v] of adminFails) if (now - v[1] >= 15 * 60000) adminFails.delete(k);
  const today = new Date().toDateString(); if (today !== aiDay) { aiDay = today; aiUse.clear(); aiIpUse.clear(); }
}, 3600e3).unref();

server.listen(PORT, () => console.log('小钳 服务器启动：端口 ' + PORT + (USE_DB ? '（连数据库中…）' : '（没有数据库，只存内存）')));
loadDB();
