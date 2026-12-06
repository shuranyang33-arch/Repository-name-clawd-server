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

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' });
  res.end('Clawd 服务器在线 🦀  在线人数：' + wss.clients.size + (AI_KEY ? '  ·  AI 已打开' : ''));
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
  const c = { ws, room, by, peer: crypto.randomBytes(6).toString('hex'), presence: {}, alive: true, bucket: 40, last: Date.now() };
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
      c.presence = m.data;
      toRoom(room, { t: 'peers', updated: [info(c)] });
    } else if (m.t === 'emit') {
      if (!TOPICS.has(m.topic) || JSON.stringify(m.data || null).length > 64000) return;
      toRoom(room, { t: 'msg', topic: m.topic, data: m.data, peer: c.peer, by: c.by });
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
