const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');

// Regression guard (2026-12-22): REM_LINES called L3() at load time, but
// `const L3` was defined ~1000 lines later. The TDZ ReferenceError killed
// the whole desktop page script mid-load, so everything defined after it
// silently never existed. page-script-syntax only compiles, never runs,
// so it could not catch this. Here we actually execute each page's inline
// script in a vm with browser stubs: top-level code must run to the end
// without throwing. Verified against the broken commit (ca8be01), which
// fails here with "Cannot access 'L3' before initialization".

const pages = ['clawd2/index.html', 'mobile.html'];

function inlineJs(html) {
  const out = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    if (/\bsrc\s*=/.test(m[1])) continue;
    const type = (m[1].match(/\btype\s*=\s*["']([^"']*)["']/) || [])[1] || '';
    if (type && !/(?:java|ecma)script|module/.test(type)) continue;
    out.push(m[2]);
  }
  return out;
}

// Callable proxy that absorbs any property access / call / construct.
function anyStub() {
  const proxy = new Proxy(function () { return proxy; }, {
    get(t, p) {
      if (p === Symbol.toPrimitive) return () => 0;
      if (p === Symbol.iterator) return function* () {};
      if (p === 'length') return 0;
      if (p === 'then') return undefined; // never thenable
      return proxy;
    },
    set() { return true; },
    apply() { return proxy; },
    construct() { return proxy; },
    has() { return true; },
  });
  return proxy;
}

function makeEl(tag) {
  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    children: [], childNodes: [], dataset: {}, attributes: {},
    style: new Proxy({}, { get: (t, p) => (p === 'setProperty' ? () => {} : ''), set: () => true }),
    classList: { add() {}, remove() {}, toggle: () => false, contains: () => false },
    appendChild(c) { this.children.push(c); return c; },
    append(...cs) { this.children.push(...cs); },
    prepend() {}, remove() {}, removeChild(c) { return c; },
    insertBefore(c) { return c; }, replaceChildren() {},
    setAttribute(k, v) { this.attributes[k] = v; },
    getAttribute(k) { return this.attributes[k] ?? null; },
    removeAttribute() {}, hasAttribute: () => false,
    addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
    querySelector: () => makeEl('div'), querySelectorAll: () => [],
    closest: () => null, contains: () => false, matches: () => false,
    getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, right: 100, bottom: 50, width: 100, height: 50 }),
    getContext: () => anyStub(), toDataURL: () => 'data:,', toBlob: cb => cb && cb(null),
    focus() {}, blur() {}, click() {}, scrollIntoView() {}, cloneNode() { return makeEl(tag); },
    textContent: '', innerHTML: '', value: '', checked: false, disabled: false,
    hidden: false, id: '', className: '', title: '', src: '', href: '',
    offsetWidth: 100, offsetHeight: 50, clientWidth: 100, clientHeight: 50,
    scrollWidth: 100, scrollHeight: 50, offsetLeft: 0, offsetTop: 0,
    parentNode: null, parentElement: null, firstChild: null, lastChild: null,
    nextSibling: null, previousSibling: null, ownerDocument: null,
  };
  return new Proxy(el, {
    get(t, p) {
      if (p in t) return t[p];
      if (typeof p === 'string' && p.startsWith('on')) return null;
      return anyStub();
    },
    set(t, p, v) { t[p] = v; return true; },
  });
}

function boot(page) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  const store = new Map();
  const storage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k), clear: () => store.clear(),
    key: () => null, length: 0,
  };
  const elCache = {};
  const sandbox = {
    console, localStorage: storage, sessionStorage: storage,
    navigator: {
      language: 'zh-CN', languages: ['zh-CN'], userAgent: 'node-test',
      platform: 'Win32', onLine: true, hardwareConcurrency: 4,
      getBattery: () => Promise.reject(new Error('no battery')),
    },
    location: {
      href: 'https://xiaoqian.app/', origin: 'https://xiaoqian.app',
      protocol: 'https:', host: 'xiaoqian.app', hostname: 'xiaoqian.app',
      pathname: '/', search: '', hash: '',
    },
    history: { pushState() {}, replaceState() {}, back() {} },
    document: {
      createElement: t => makeEl(t),
      createElementNS: (ns, t) => makeEl(t),
      createTextNode: t => ({ textContent: t }),
      querySelector: () => makeEl('div'), querySelectorAll: () => [],
      getElementById: id => elCache[id] || (elCache[id] = makeEl('div')),
      getElementsByClassName: () => [], getElementsByTagName: () => [],
      body: makeEl('body'), head: makeEl('head'), documentElement: makeEl('html'),
      addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
      hidden: false, visibilityState: 'visible', readyState: 'complete',
      title: '', cookie: '', domain: 'xiaoqian.app',
      fonts: { ready: Promise.resolve(), add() {}, check: () => true },
      elementFromPoint: () => null, hasFocus: () => true, activeElement: null,
      execCommand: () => false, createRange: () => anyStub(),
    },
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    fetch: () => Promise.reject(new Error('offline')),
    WebSocket: class { constructor() { this.readyState = 3; } send() {} close() {} addEventListener() {} },
    Image: class { constructor() { setTimeout(() => this.onerror && this.onerror(), 0); } },
    Audio: class { play() { return Promise.reject(new Error('no audio')); } pause() {} },
    AudioContext: class {
      constructor() { this.state = 'suspended'; }
      createOscillator() { return anyStub(); }
      createGain() { return anyStub(); }
      resume() { return Promise.resolve(); }
    },
    matchMedia: () => ({ matches: false, media: '', addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
    getComputedStyle: () => new Proxy({}, { get: () => '' }),
    alert() {}, confirm: () => false, prompt: () => null,
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, scrollX: 0, scrollY: 0,
    addEventListener() {}, removeEventListener() {}, dispatchEvent: () => true,
    CustomEvent: class { constructor(t, o) { this.type = t; Object.assign(this, o); } },
    Event: class { constructor(t) { this.type = t; } },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} unobserve() {} },
    IntersectionObserver: class { observe() {} disconnect() {} unobserve() {} },
    screen: { width: 1920, height: 1080, availWidth: 1920, availHeight: 1040, colorDepth: 24, pixelDepth: 24, orientation: { type: 'landscape-primary', angle: 0, addEventListener() {} } },
    visualViewport: { width: 1280, height: 800, scale: 1, offsetLeft: 0, offsetTop: 0, pageLeft: 0, pageTop: 0, addEventListener() {}, removeEventListener() {} },
    performance: { now: () => 0, timeOrigin: 0 },
    crypto: require('node:crypto').webcrypto,
    URL, URLSearchParams, TextEncoder, TextDecoder, Intl,
    atob: b => Buffer.from(b, 'base64').toString('binary'),
    btoa: s => Buffer.from(s, 'binary').toString('base64'),
    queueMicrotask, structuredClone,
    AbortController, AbortSignal, Blob, File, FormData, Headers, Request, Response,
    // Desktop shell channel (ordinary web page lacks it; shell provides it).
    claude: new Proxy({}, { get: () => () => Promise.resolve(null) }),
  };
  for (const g of [
    'Path2D', 'DOMParser', 'XMLSerializer', 'FileReader', 'Worker',
    'BroadcastChannel', 'MessageChannel', 'EventSource', 'RTCPeerConnection',
    'MediaRecorder', 'HTMLElement', 'Element', 'Node', 'SVGElement',
    'OffscreenCanvas', 'createImageBitmap', 'speechSynthesis',
    'SpeechSynthesisUtterance', 'webkitAudioContext', 'PointerEvent',
    'MouseEvent', 'KeyboardEvent', 'TouchEvent', 'WheelEvent', 'DragEvent',
    'DOMRect', 'DOMPoint', 'DOMMatrix', 'CSS', 'FontFace', 'MediaStream',
    'indexedDB', 'caches', 'Notification', 'getSelection', 'scrollTo',
    'scrollBy', 'open', 'close', 'postMessage', 'requestIdleCallback',
    'cancelIdleCallback', 'isSecureContext', 'crossOriginIsolated',
  ]) {
    if (!(g in sandbox)) sandbox[g] = anyStub();
  }
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.top = sandbox;
  sandbox.parent = sandbox;
  vm.createContext(sandbox);
  const scripts = inlineJs(html);
  assert.ok(scripts.length > 0, `${page} should have inline JS`);
  scripts.forEach((code, i) => {
    new vm.Script(code + '\n;globalThis.__bootDone = true;', { filename: `${page}#script${i}` })
      .runInContext(sandbox, { timeout: 5000 });
  });
  assert.equal(sandbox.__bootDone, true, `${page} script must run to the end`);
}

for (const page of pages) {
  test(`page boots (top-level script runs to end): ${page}`, async () => {
    const rejections = [];
    const onRejection = e => rejections.push(e);
    process.on('unhandledRejection', onRejection);
    try {
      boot(page);
      await new Promise(r => setImmediate(r));
      await new Promise(r => setImmediate(r));
    } finally {
      process.removeListener('unhandledRejection', onRejection);
    }
    const fatal = rejections.filter(e => e instanceof ReferenceError);
    assert.deepEqual(fatal.map(e => e.message), [],
      `${page} must not throw ReferenceError during boot`);
  });
}
