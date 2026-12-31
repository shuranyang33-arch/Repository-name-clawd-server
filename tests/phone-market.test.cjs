const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
const desk = read('clawd2/index.html'), phone = read('mobile.html');
const block = s => { const a = s.indexOf('const LIFE_STOCKS='), b = s.indexOf('const LIFE_NEWS=') > 0 && s.indexOf('const LIFE_NEWS=') > a ? s.indexOf('const LIFE_NEWS=') : s.indexOf('const MKI='); assert.ok(a >= 0 && b > a); return s.slice(a, b).trim(); };

test('phone prices use exactly the same algorithm as the computer', () => {
  assert.equal(block(phone), block(desk));
  const run = src => { const c = vm.createContext({}); vm.runInContext(src + ';globalThis.out=LIFE_STOCKS.map(([id])=>[id,[0,1,500,100000,987654,Math.floor(1797170000000/LIFE_SLOT)].map(s=>lifeStockPrice(id,s))])', c); return JSON.stringify(c.out); };
  assert.equal(run(block(phone)), run(block(desk)));
});

test('computer answers a phone request and pushes holdings after each trade', () => {
  assert.match(desk, /if\(k==='mktask'\)\{if\(p\.by===myBy\(\)\)marketToPhone\(m\.peer\);return\}/);   // 只回答自己的手机
  assert.match(desk, /pos\.c=Math\.round\(pos\.c\*100\)\/100;saveHome\(\);saveLife\(\);homeRefresh\(\);marketToPhones\(\);/);
  assert.match(desk, /filter\(p=>p\.isMe&&!p\.sameTab&&p\.presence\?\.mob\)/);                              // 只推给自己的手机
  assert.match(desk, /fr:'mkt',\.\.\.marketSnap\(\)/);
});

test('phone plays Shell Street itself from the cloud save, computer off included', () => {
  assert.match(phone, /<button data-t="mk"><svg.*?<\/svg>贝壳街<\/button>/);
  assert.match(phone, /<button data-c="dm" class="on">私聊<\/button>/); // 私聊收进聊天栏分段
  assert.match(phone, /<section id="s-mk">/);
  assert.match(phone, /t:'saveGet'/);
  assert.match(phone, /t:'savePut',baseRev:SV\.baseRev/);
  assert.match(phone, /mergeSave\(SV\.baseData,SV\.data,r\.data/); // conflict merges, never blind-overwrites
  for (const fn of ['tradeM', 'levTradeM', 'levCloseM', 'tipBuyM', 'giveAllowM', 'sendDM', 'claimScratchM', 'renderAllow', 'renderDM', 'renderInstall'])
    assert.ok(phone.includes('function ' + fn) || phone.includes('async function ' + fn), fn);
  for (const t of ["t:'gameStart'", "t:'lottoBuy'", "t:'scratchBuy'", "t:'mktNewsGet'", "t:'ai'"])
    assert.ok(phone.includes(t), t);
  assert.match(phone, /beforeinstallprompt/); // PWA install
  assert.match(phone, /serviceWorker.*register\('\/sw\.js'\)/);
  assert.doesNotMatch(phone, /仅查看|不能买卖|要买卖请在电脑上/);
});

test('phone stock quantity is custom per stock like the computer', () => {
  assert.doesNotMatch(phone, /\[1,10,100,1000\]/); // no fixed 1/10/100/1000 presets
  assert.match(phone, /qtyBy:\{\}/);
  assert.match(phone, /qinp\.type='number';qinp\.inputMode='numeric'/); // type any number
  assert.match(phone, /qrange\.type='range'/); // and drag a slider, same as desktop
  assert.match(phone, /maxBuy=r\.price\?Math\.min\(maxBuyShares\(r\.price,SV\.data\.home\.coins\)/);
  assert.match(phone, /tradeM\(r\.id,'buy',qty\)/);
  assert.match(phone, /tradeM\(r\.id,'sell',qty\)/);
  assert.match(phone, /levTradeM\(r\.id,'long',qty\)/);
  assert.match(phone, /全部卖出/); assert.match(phone, /梭哈/);
  assert.match(phone, /async function tradeM\(id,side,qty\)/);
});
