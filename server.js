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
  res.end('Clawd 服务器在线 🦀  在线人数：' + wss.clients.size);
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
  send(ws, { t: 'welcome', persist: PERSIST, peer: c.peer, peers: [...rooms.get(room)].map(info) });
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
