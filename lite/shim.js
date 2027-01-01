// 把 Claude 应用里用到的能力，换成本地 Electron + 自己的联机服务器。
// AI 聊天：通过联机服务器转发（服务器上设了 AI_KEY 才有），key 不放在用户电脑上。
(function () {
  const L = window.lite;
  const DEFAULT_SERVER = 'https://xiaoqian.app'; // 自己的域名排第一，国内一般能直达
  const OLD_SERVER = 'https://xiaoqian.shuranyang33.workers.dev'; // 旧固定地址排第二（国内常被拦）
  const BACKUP_SERVER = 'https://ywlm6o2iang2-production-51d0o10j.europe-west1.suga.run'; // 备用直达服务器本体
  const AUTO_SERVERS = [DEFAULT_SERVER, BACKUP_SERVER, OLD_SERVER]; // workers.dev 国内常被拦排最后，备用直达排第二，少等一轮 8 秒超时
  const ls = { get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: k => { try { localStorage.removeItem(k); } catch {} } };
  // 把手机上的小钳接过来：换身份要赶在页面读存档之前做，这台电脑原来那只空的清掉，界面设置留着
  try {
    const mv = JSON.parse(localStorage.getItem('lite-move') || 'null');
    if (mv) {
      localStorage.removeItem('lite-move');
      if (/^[a-z0-9]{8,40}$/.test(mv.u) && /^[a-z0-9]{24,64}$/.test(mv.k)) {
        const keep = /^(lite-server-ok|clawd-(lang|theme|top|size|follow.*|auto.*|lastver|abk|abkat))$/, drop = [];
        for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^(clawd-|lite-)/.test(k) && !keep.test(k)) drop.push(k); }
        drop.forEach(k => localStorage.removeItem(k));
        ls.set('lite-uid', mv.u); ls.set('lite-ukey', mv.k); ls.set('lite-nick', String(mv.n || '').slice(0, 20)); ls.set('clawd-tour', '1'); ls.set('clawd-comb', 'true'); ls.set('clawd-moved', '1');
      }
    }
  } catch {}
  let uid = ls.get('lite-uid', '');
  if (!/^[a-z0-9]{16,}$/.test(uid)) { uid = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 20); ls.set('lite-uid', uid); }
  // 身份钥匙：只有自己知道，连服务器时带上，别人光知道 uid 冒充不了
  let ukey = ls.get('lite-ukey', '');
  if (!/^[a-z0-9]{24,64}$/.test(ukey)) { ukey = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 32); ls.set('lite-ukey', ukey); }
  // 窗口 id：断线重连、刷新页面都不变，另开一个窗口才不同；服务器靠它把同一窗口的旧「幽灵连接」立刻踢掉
  let iid = ''; try { iid = sessionStorage.getItem('lite-iid') || ''; } catch {}
  if (!/^[a-z0-9]{8,32}$/.test(iid)) { iid = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 16); try { sessionStorage.setItem('lite-iid', iid); } catch {} }
  const normSrv = v => String(v || '').trim().replace(/^ws(s?):\/\//i, 'http$1://').replace(/\/+$/, '');
  // 服务器全部固定：只用固定三地址自动切换，不再接受手动自定义地址。
  // 以前填过的自定义地址直接清掉，免得填错/旧地址一直连不上；上次连上的固定地址排前面。
  ls.del('lite-server');
  const candidates = () => {
    const ok = normSrv(ls.get('lite-server-ok', ''));
    if (ok && !AUTO_SERVERS.includes(ok)) ls.del('lite-server-ok');
    return ok && AUTO_SERVERS.includes(ok) ? [ok, ...AUTO_SERVERS.filter(x => x !== ok)] : AUTO_SERVERS;
  };
  let curServer = candidates()[0] || DEFAULT_SERVER;
  const server = () => curServer;
  window.claudeLite = {
    getNick: () => ls.get('lite-nick', ''),
    setNick: v => ls.set('lite-nick', String(v).slice(0, 20)),
    getServer: server,
    setServer: () => { ls.del('lite-server'); }, // 服务器固定，不接受手动改地址
    uid,
    ukey
  };

  /* ---------- 联机房间 ---------- */
  function makeRoom() {
    const peers = new Map(); const handlers = {}; const peerCbs = []; const pending = {};
    function lookHash(t) { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return t.length + '-' + h.toString(36); } // 和 server.js 里的一模一样
    let srvSlim = false, sentLook = ''; // 造型没变就不重发整张图
    const sendPres = () => { const h = myPres.look ? lookHash(JSON.stringify(myPres.look)) : ''; if (srvSlim && h && h === sentLook) { const { look, ...rest } = myPres; send({ t: 'presence', data: { ...rest, ls: h } }); return; } if (send({ t: 'presence', data: myPres })) sentLook = h; };
    let ws = null, myPeer = '', welcomed = false, persist = false, myPres = {}, backoff = 1000, reqN = 0;
    const deco = p => ({ peer: p.peer, by: p.by, presence: p.presence || {}, kind: 'viewer', isMe: p.by === uid, sameTab: p.peer === myPeer, snap: !!p._snap });
    const fire = ch => { const all = [...peers.values()].map(deco); ch = { peers: all, joined: (ch.joined || []).map(deco), left: (ch.left || []).map(deco), updated: (ch.updated || []).map(deco) }; peerCbs.forEach(f => { try { f(ch); } catch (e) { console.error(e); } }); };
    function url(srv) {
      let s = srv || server(); if (!s) return '';
      if (!/^wss?:\/\//i.test(s)) { const h = s.replace(/^https?:\/\//i, ''); s = (/^http:\/\//i.test(s) || /^(localhost|127\.|192\.168\.|10\.)/.test(h) ? 'ws://' : 'wss://') + h; } // http:// → ws://，https:// → wss://
      s = s.replace(/^http/i, 'ws').replace(/\/+$/, '');
      return s + '/?room=clawd&uid=' + uid + '&k=' + ukey + '&iid=' + iid + '&ls=1';
    }
    let candIdx = 0;
    function connect() {
      const list = candidates(); if (!list.length) return;
      if (candIdx >= list.length) candIdx = 0;
      curServer = list[candIdx];
      const u = url(curServer); if (!u) return;
      let sock; try { sock = new WebSocket(u); } catch { return failover(); }
      ws = sock;
      // 主地址被拦时 WebSocket 可能长时间挂着不报错：8 秒没 welcome 就切下一个候选
      const timer = setTimeout(() => { if (ws === sock && !welcomed) { try { sock.close(); } catch {} } }, 8000);
      sock._timer = timer;
      sock.onmessage = ev => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        if (m.t === 'welcome') {
          myPeer = m.peer; welcomed = true; persist = !!m.persist; setAI(!!m.ai); backoff = 1000; peers.clear();
          if (AUTO_SERVERS.includes(curServer)) ls.set('lite-server-ok', curServer); // 记住能用的，下次优先
          // 名单快照里的「另一个自己」可能是还没被心跳清掉的幽灵连接（重启/网卡重连）：先标记，等它真的更新过 presence（活窗口每分钟都会推）才算数，页面不拿它当客人渲染
          (m.peers || []).forEach(p => { if (p.by === uid && p.peer !== myPeer) p._snap = 1; peers.set(p.peer, p); });
          srvSlim = m.ls === 1; sentLook = ''; if (Object.keys(myPres).length) sendPres();
          fire({ joined: m.peers });
        } else if (m.t === 'peers') {
          (m.joined || []).forEach(p => peers.set(p.peer, p));
          (m.updated || []).forEach(p => { if (p.presence && p.presence.ls) { delete p.presence.ls; const old = peers.get(p.peer); if (old && old.presence && old.presence.look) p.presence.look = old.presence.look; } peers.set(p.peer, p); });
          const left = (m.left || []).map(id => peers.get(id)).filter(Boolean);
          (m.left || []).forEach(id => peers.delete(id));
          fire({ joined: m.joined, updated: m.updated, left });
        } else if (m.t === 'needLook') { sentLook = ''; if (Object.keys(myPres).length) sendPres();
        } else if (m.t === 'msg') {
          const f = handlers[m.topic]; if (!f) return;
          try { f({ topic: m.topic, data: m.data, peer: m.peer, by: m.by, isMe: m.by === uid, sameTab: m.peer === myPeer }); } catch (e) { console.error(e); }
        } else if (m.t === 'res' && pending[m.id]) { pending[m.id](m); delete pending[m.id]; }
      };
      sock.onclose = ev => {
        clearTimeout(sock._timer);
        if (ws !== sock) return;
        const wasWelcomed = welcomed;
        if (ev && ev.code === 4001) { badKey = true; try { window.dispatchEvent(new Event('clawd-badkey')); } catch {} }
        const gone = [...peers.values()].filter(p => p.peer !== myPeer);
        welcomed = false; peers.clear(); if (gone.length) fire({ left: gone });
        Object.values(pending).forEach(f => f({ ok: false, err: 'offline' })); for (const k in pending) delete pending[k];
        if (wasWelcomed) retry(); else failover(); // 没连上就换下一个地址；连上过断线先重连同一个
      };
    }
    let badKey = false;
    function retry() { if (badKey) return; setTimeout(connect, backoff); backoff = Math.min(30000, backoff * 2); }
    function failover() { if (badKey) return; const list = candidates(); candIdx++;
      if (candIdx < list.length) setTimeout(connect, 300); // 还有备用地址，马上试
      else { candIdx = 0; retry(); } }
    function send(o) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(o)); return true; } return false; }
    function request(o, ms) { return new Promise((res, rej) => { const id = ++reqN; o.id = id; if (!send(o)) return rej({ code: 'unavailable', message: 'offline' }); pending[id] = res; setTimeout(() => { if (pending[id]) { delete pending[id]; rej({ code: 'unavailable', message: 'timeout' }); } }, ms || 8000); }); }
    connect();
    const room = {
      presence: async d => { myPres = { ...d, nick: window.claudeLite.getNick() || '朋友' }; sendPres(); },
      peers: () => [...peers.values()].map(deco),
      onPeers: (cb) => { peerCbs.push(cb); if (welcomed) setTimeout(() => cb({ peers: [...peers.values()].map(deco), joined: [...peers.values()].map(deco), left: [], updated: [] }), 0); return () => { const i = peerCbs.indexOf(cb); if (i >= 0) peerCbs.splice(i, 1); }; },
      on: (t, f) => { handlers[t] = f; return () => { if (handlers[t] === f) delete handlers[t]; }; },
      emit: async (topic, data) => { if (!send({ t: 'emit', topic, data })) throw new Error('offline'); },
      _request: request,
      _persist: () => persist
    };
    return room;
  }
  let aiOn = false;
  function setAI(v) { if (v === aiOn) return; aiOn = v; document.documentElement.classList.toggle('noai', !v); window.dispatchEvent(new Event('clawd-ai')); }
  window.claudeLite.ai = () => aiOn;
  window.claudeLite.reportAI = txt => getRoom()._request({ t: 'aiRep', txt }, 15000).catch(() => ({ ok: false }));
  document.addEventListener('DOMContentLoaded', () => document.documentElement.classList.toggle('noai', !aiOn));
  const ERR = { limit: '今天聊太多啦，明天再来找我吧', busy: '等我先回完上一句', noai: '服务器还没打开 AI', bad: '这句我没看懂', offline: '连不上服务器' };
  async function sample(msgs, opts) {
    const tr = s => (window.__T || (x => x))(s); // 页面的翻译（英文 / 德文界面时）
    if (!server()) throw { code: 'unavailable', message: tr('还没设置联机服务器') };
    const r = await getRoom()._request({ t: 'ai', msgs }, 50000).catch(() => ({ ok: false, err: 'offline' }));
    if (!r.ok) throw { code: r.err === 'limit' ? 'rate_limited' : 'unavailable', message: tr(ERR[r.err] || r.msg || 'AI 出了点问题') };
    try { opts?.onText?.({ text: r.text }); } catch {}
    return { text: r.text };
  }

  let roomP = null;
  const getRoom = () => (roomP = roomP || makeRoom());

  /* ---------- 兑换码存储（只支持 codes/xxx） ---------- */
  const db = {
    doc(p) {
      const m = /^codes\/([A-Z0-9]{4}-[A-Z0-9]{4})$/i.exec(p);
      if (!m) { const bad = () => Promise.reject({ code: 'invalid_argument', message: 'lite' }); return { get: bad, set: bad, update: bad, delete: bad, onSnapshot: () => () => {} }; }
      const code = m[1].toUpperCase();
      return {
        get: async () => { const r = await getRoom()._request({ t: 'codeGet', code }); if (!r.ok) throw { code: 'unavailable' }; return { exists: !!r.val, data: () => r.val || undefined }; },
        set: async v => { if (!getRoom()._persist()) throw { code: 'unavailable' }; const r = await getRoom()._request({ t: 'codeSet', code, val: v }); if (!r.ok) throw { code: r.err === 'exists' ? 'invalid_argument' : 'unavailable' }; }
      };
    },
    collection() { throw new TypeError('lite'); }
  };

  /* ---------- 用户 ---------- */
  const user = {
    me: async () => ({ color: null }),
    id: async () => uid,
    profiles: async ids => { const out = {}; const ps = roomP ? getRoom().peers() : []; ids.forEach(id => { if (id === uid) out[id] = { name: window.claudeLite.getNick() || '我' }; else { const p = ps.find(x => x.by === id && x.presence?.nick); if (p) out[id] = { name: String(p.presence.nick).slice(0, 20) }; } }); return out; }
  };

  /* ---------- 桌面 ---------- */
  const inv = L.invoke;
  let vb = { x: (screen.availLeft || 0) + (screen.availWidth || 1280) - 160, y: (screen.availTop || 0) + (screen.availHeight || 800) - 140, width: 120, height: 110 };
  /* 多屏幕：真窗口铺满所有屏工作区的并集，wrap 的页面坐标要按并集左上角算；
     旧外壳没有 displays 接口就退回 availLeft/Top（单屏和以前一样） */
  let org = null;
  const fetchOrg = () => { try { const r = L.invoke('displays'); r && r.then && r.then(ds => { if (Array.isArray(ds) && ds.length) { org = { x: Math.min(...ds.map(d => d.x)), y: Math.min(...ds.map(d => d.y)) }; applyVB(); } }).catch(() => {}); } catch {} };
  fetchOrg(); setInterval(fetchOrg, 30000);
  function applyVB() {
    const w = document.getElementById('wrap'); if (!w) return;
    const ax = org ? org.x : (screen.availLeft || 0), ay = org ? org.y : (screen.availTop || 0);
    Object.assign(w.style, { position: 'absolute', left: Math.round(vb.x - ax) + 'px', top: Math.round(vb.y - ay) + 'px', width: Math.round(vb.width) + 'px', height: Math.round(vb.height) + 'px' });
  }
  document.addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style');
    st.textContent = 'html,body{overflow:hidden}*{app-region:no-drag!important;-webkit-app-region:no-drag!important}';
    document.head.appendChild(st); applyVB();
  });
  const desktop = {
    // 真窗口铺满整个屏幕（透明、点击穿透），这里的"窗口"其实是页面里的 #wrap 那一块：
    // 不再让 Windows 改窗口大小，弹窗就不会跑出去
    window: {
      virtual: true,
      getOptions: async () => ({ applied: { frame: false, transparent: true, alwaysOnTop: await inv('isTop') } }),
      setOptions: async o => { if ('alwaysOnTop' in o) await inv('setTop', o.alwaysOnTop); return { applied: 'now' }; },
      getBounds: async () => ({ ...vb }),
      setBounds: async b => { vb = { ...vb, ...b }; applyVB(); },
      setIgnoreMouseEvents: (v, o) => inv('ignore', v, o),
      setFocusable: v => inv('focusable', v)
    },
    screen: { getCursorScreenPoint: st => inv('cursor', st) }, // st：页面 poll 顺带报的心跳（拖动状态 + 可交互区域），外壳看门狗用；旧外壳会忽略这个参数
    Menu: {
      popup: async tpl => {
        const fns = []; const ser = items => items.map(it => { const o = { label: it.label, type: it.type, checked: it.checked, enabled: it.enabled }; if (it.submenu) o.submenu = ser(it.submenu); if (typeof it.click === 'function') { o.id = fns.length; fns.push(it.click); } return o; });
        /* Windows 的原生菜单要从「前台窗口」弹出：小钳平时是「不可聚焦」的窗口，菜单会出来、悬停有反应，但点不动（切走再切回来才好）。
           弹菜单前先让窗口可聚焦并拿到前台，菜单关了再还原成页面原来要的状态（打字时才需要可聚焦） */
        try { await inv('focusable', true); } catch {}
        let id = null;
        try { id = await inv('menu', ser(tpl)); } finally { try { await inv('focusable', !!window.__focOn); } catch {} }
        if (id != null && fns[id]) fns[id]();
      }
    },
    app: { dock: { setIcon: async () => {} } },
    os: { platform: () => inv('platform') },
    fs: { readdir: p => inv('readdir', p), stat: p => inv('stat', p) },
    shell: { trashItem: p => inv('trash', p) },
    permissions: { state: async () => 'granted', request: async n => Object.fromEntries((n || []).map(k => [k, 'granted'])), manage: async () => {} },
    install: { state: async () => 'installed' }
  };

  window.claude = {
    use: async name => {
      if (name === 'desktop') return desktop;
      if (name === 'room') return server() ? getRoom() : null;
      if (name === 'db') return server() ? db : null;
      if (name === 'user') return user;
      if (name === 'sample') return server() ? sample : null;
      return null; // dictation、mcp：这个版本没有
    }
  };
})();
