// Clawd 联机服务器：转发串门、戳一戳、群聊、猜拳，并保存兑换码。
// 运行：npm install && npm start    （端口用环境变量 PORT，默认 8787）
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 8787;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
// 免费服务器重启会清空硬盘：只有设置了 DATA_DIR（挂了持久硬盘）才发短兑换码
const PERSIST = !!process.env.DATA_DIR;
const TOPICS = new Set(['gchat', 'note', 'poke', 'rps']);
const MAX_CODES = 20000;
// AI 聊天（可选）：在 Render 的 Environment 里填 AI_KEY 就会打开
// 默认用智谱的免费模型 glm-4-flash；换别家（OpenAI 兼容接口）就改 AI_URL 和 AI_MODEL
const AI_KEY = process.env.AI_KEY || '';
const AI_URL = process.env.AI_URL || 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
const AI_MODEL = process.env.AI_MODEL || 'glm-4-flash';
const AI_DAILY = +process.env.AI_DAILY || 150; // 每个人每天最多问几句
const aiUse = new Map(); let aiDay = new Date().toDateString();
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
const SEA = new Map(); const SEA_BAN = new Map(); // key -> 下架时的记录（后台能看到、能恢复）
const SEA_U = /^[.WRrKGgPpBbNnSYLl]{256}$/; const SEA_K = new Set(['f', 'g', 's', 'x', 'h', 'u']);
const BAD = /(傻逼|傻b|煞笔|sb|操你|草你|日你|cnm|nmsl|妈的|鸡巴|屌|逼|婊|贱人|去死|色情|黄图|约炮|裸|fuck|shit|bitch|cunt|dick|porn|sex|nigg|nazi|hitler)/i;
const seaKey = (k, u) => crypto.createHash('sha1').update(k + ':' + u).digest('hex').slice(0, 16);
fs.mkdirSync(DATA_DIR, { recursive: true });
const CODES_FILE = path.join(DATA_DIR, 'codes.json');
let codes = {};
try { codes = JSON.parse(fs.readFileSync(CODES_FILE, 'utf8')) || {}; } catch { codes = {}; }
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
  return JSON.stringify({ id: '/m', name: 'Clawd 小螃蟹', short_name: 'Clawd', start_url: '/m' + (h ? '?' + h : ''), scope: '/', display: 'standalone', background_color: '#fbf3ec', theme_color: '#d97757', icons: [{ src: '/icon.png', sizes: '256x256', type: 'image/png', purpose: 'any' }] });
};
const SW = "self.addEventListener('install',e=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',()=>{});";
// ---------- 上帝视角（后台）：在 Render 的 Environment 里设 ADMIN_KEY 才能用 ----------
// 只管漂流瓶这类公开内容；私信（小纸条、敲门）服务器不存，后台也看不到。
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const adminFails = new Map(); // ip -> [次数, 开始时间]
const shortId = by => String(by).slice(0, 6);
const seaRow = (key, v) => ({ key, n: v.n, k: v.k, u: v.u, nick: v.nick || '', who: shortId(v.by), t: v.t, rep: v.rep ? v.rep.size : 0, why: v.why, bt: v.bt });
function adminApi(req, res) {
  const json = (code, o) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  if (!ADMIN_KEY) return json(503, { err: '服务器还没设置 ADMIN_KEY' });
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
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
    else if (m.act === 'purge') { const who = String(m.who || ''); for (const [k2, v] of [...SEA]) if (shortId(v.by) === who) { SEA.delete(k2); SEA_BAN.set(k2, { ...v, why: '后台清掉这个人的', bt: Date.now() }); } }
    let online = 0, mob = 0; for (const set of rooms.values()) for (const c of set) { online++; if (c.mob) mob++; }
    json(200, { online, mob, ai: !!AI_KEY, sea: [...SEA].map(([k2, v]) => seaRow(k2, v)).sort((x, y) => y.t - x.t), ban: [...SEA_BAN].map(([k2, v]) => seaRow(k2, v)).sort((x, y) => (y.bt || 0) - (x.bt || 0)) });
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
  if (p === '/icon.png') { const b = fileOr('icon.png'); if (b) return out('image/png', b, 'max-age=86400'); }
  if (p === '/admin') { const b = fileOr('admin.html'); if (b) return out('text/html; charset=utf-8', b); }
  if (p === '/admin/api' && req.method === 'POST') return adminApi(req, res);
  if (p !== '/') { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('没有这个页面'); }
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' });
  res.end('Clawd 服务器在线 🦀  在线人数：' + wss.clients.size + (AI_KEY ? '  ·  AI 已打开' : '') + (fileOr('mobile.html') ? '  ·  手机版：/m' : ''));
});
const wss = new WebSocketServer({ server, maxPayload: 300 * 1024 });

const rooms = new Map(); // room -> Set<client>
const info = c => ({ peer: c.peer, by: c.by, presence: c.presence });
function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function toRoom(room, obj, except) {
  const s = JSON.stringify(obj);
  for (const c of rooms.get(room) || []) if (c !== except && c.ws.readyState === 1) c.ws.send(s);
}

wss.on('connection', (ws, req) => {
  const u = new URL(req.url, 'http://x');
  const room = (u.searchParams.get('room') || 'clawd').replace(/[^\w-]/g, '').slice(0, 32) || 'clawd';
  const by = (u.searchParams.get('uid') || '').replace(/[^a-z0-9]/gi, '').slice(0, 40);
  if (by.length < 8) { ws.close(4000, 'bad uid'); return; }
  const c = { ws, room, by, peer: crypto.randomBytes(6).toString('hex'), presence: {}, mob: u.searchParams.get('mob') === '1', alive: true, bucket: 40, last: Date.now() };
  // 手机网页连进来：一开始就标好「在手机上」，朋友家的螃蟹不会把它当成来串门的
  if (c.mob) c.presence = { mob: 1, vis: false };
  if (!rooms.has(room)) rooms.set(room, new Set());
  rooms.get(room).add(c);
  send(ws, { t: 'welcome', persist: PERSIST, ai: !!AI_KEY, peer: c.peer, peers: [...rooms.get(room)].map(info) });
  toRoom(room, { t: 'peers', joined: [info(c)] }, c);

  ws.on('pong', () => { c.alive = true; });
  ws.on('message', raw => {
    // 简单限流：每秒补 8 个，最多攒 40 个
    const now = Date.now();
    c.bucket = Math.min(40, c.bucket + (now - c.last) / 125); c.last = now;
    if (c.bucket < 1) return; c.bucket--;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'presence') {
      if (!m.data || typeof m.data !== 'object' || JSON.stringify(m.data).length > 12000) return;
      c.presence = c.mob ? { ...m.data, mob: 1, vis: false } : m.data;
      toRoom(room, { t: 'peers', updated: [info(c)] });
    } else if (m.t === 'emit') {
      if (!TOPICS.has(m.topic) || JSON.stringify(m.data || null).length > 64000) return;
      const out = { t: 'msg', topic: m.topic, data: m.data, peer: c.peer, by: c.by };
      const to = m.data && typeof m.data.to === 'string' && m.data.to !== '*' ? m.data.to : '';
      if (!to) { toRoom(room, out); return; }
      // 私信（小纸条、敲门、加好友、猜拳…）只发给收件人那个人（包括 TA 的手机），不再全房间广播
      const set = rooms.get(room) || new Set();
      let target = null; for (const x of set) if (x.peer === to) { target = x; break; }
      if (!target) return;
      const s = JSON.stringify(out);
      for (const x of set) if (x.by === target.by && x.ws.readyState === 1) x.ws.send(s);
    } else if (m.t === 'ai') {
      if (!AI_KEY) return send(ws, { t: 'res', id: m.id, ok: false, err: 'noai' });
      if (c.aiBusy) return send(ws, { t: 'res', id: m.id, ok: false, err: 'busy' });
      const today = new Date().toDateString(); if (today !== aiDay) { aiDay = today; aiUse.clear(); }
      const used = aiUse.get(by) || 0; if (used >= AI_DAILY) return send(ws, { t: 'res', id: m.id, ok: false, err: 'limit' });
      let msgs = typeof m.msgs === 'string' ? [{ role: 'user', content: m.msgs }] : Array.isArray(m.msgs) ? m.msgs : null;
      if (!msgs || !msgs.length) return send(ws, { t: 'res', id: m.id, ok: false, err: 'bad' });
      msgs = msgs.slice(-20).map(x => ({ role: x && x.role === 'assistant' ? 'assistant' : 'user', content: String((x && x.content) || '').slice(0, 6000) }));
      aiUse.set(by, used + 1); c.aiBusy = true;
      askAI(msgs).then(text => send(ws, { t: 'res', id: m.id, ok: true, text }))
        .catch(e => { console.log('AI 出错：', e.message); send(ws, { t: 'res', id: m.id, ok: false, err: 'ai', msg: String(e.message || e).slice(0, 200) }); })
        .finally(() => { c.aiBusy = false; });
    } else if (m.t === 'seaPut') {
      const k = String(m.k || ''), u = String(m.u || ''), n = String(m.n || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 12);
      if (!SEA_K.has(k) || !SEA_U.test(u) || !/[^.]/.test(u)) return send(ws, { t: 'res', id: m.id, ok: false, err: 'bad' });
      if (BAD.test(n.replace(/\s/g, ''))) return send(ws, { t: 'res', id: m.id, ok: false, err: 'name' });
      const key = seaKey(k, u);
      if (SEA_BAN.has(key)) return send(ws, { t: 'res', id: m.id, ok: false, err: 'banned' });
      if (!SEA.has(key)) {
        const mine = [...SEA.entries()].filter(([, v]) => v.by === by);
        if (mine.length >= 5) SEA.delete(mine.sort((a, b) => a[1].t - b[1].t)[0][0]);
        if (SEA.size >= 3000) SEA.delete(SEA.keys().next().value);
        const nick = String((c.presence && c.presence.nick) || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 20);
        SEA.set(key, { n: n || '无名装扮', k, u, by, nick, rep: new Set(), t: Date.now() });
      }
      send(ws, { t: 'res', id: m.id, ok: true, key });
    } else if (m.t === 'seaGet') {
      const list = [...SEA.entries()].filter(([, v]) => v.by !== by);
      if (!list.length) return send(ws, { t: 'res', id: m.id, ok: true, it: null });
      const [key, v] = list[Math.floor(Math.random() * list.length)];
      send(ws, { t: 'res', id: m.id, ok: true, it: { key, n: v.n, k: v.k, u: v.u } });
    } else if (m.t === 'seaRep') {
      const key = String(m.key || ''); const v = SEA.get(key);
      if (v && v.by !== by) { v.rep.add(by); if (v.rep.size >= 2) { SEA.delete(key); SEA_BAN.set(key, { ...v, why: '被举报', bt: Date.now() }); console.log('漂流瓶下架：', v.n); } }
      send(ws, { t: 'res', id: m.id, ok: true });
    } else if (m.t === 'seaDel') {
      const k = String(m.k || ''), u = String(m.u || ''); const key = seaKey(k, u); const v = SEA.get(key);
      if (v && v.by === by) SEA.delete(key);
      send(ws, { t: 'res', id: m.id, ok: true });
    } else if (m.t === 'codeGet') {
      const k = String(m.code || '').toUpperCase();
      send(ws, { t: 'res', id: m.id, ok: true, val: codes[k] || null });
    } else if (m.t === 'codeSet') {
      if (!PERSIST) return send(ws, { t: 'res', id: m.id, ok: false, err: 'nopersist' });
      const k = String(m.code || '').toUpperCase();
      const v = m.val;
      if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(k) || !v || typeof v.u !== 'string' || v.u.length !== 256) return send(ws, { t: 'res', id: m.id, ok: false, err: 'bad' });
      if (codes[k]) return send(ws, { t: 'res', id: m.id, ok: false, err: 'exists' });
      if (Object.keys(codes).length >= MAX_CODES) return send(ws, { t: 'res', id: m.id, ok: false, err: 'full' });
      codes[k] = { n: String(v.n || '').slice(0, 24), u: v.u, k: String(v.k || 'u').slice(0, 2), by: String(v.by || '').slice(0, 24), t: Date.now() };
      saveCodes();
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
}, 30000);

server.listen(PORT, () => console.log('Clawd 服务器启动：端口 ' + PORT));
