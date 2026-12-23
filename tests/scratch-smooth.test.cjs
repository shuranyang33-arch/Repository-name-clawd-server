const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const page = fs.readFileSync(path.join(__dirname, '..', 'clawd2', 'index.html'), 'utf8');
const coat = page.slice(page.indexOf('function scratchCoatInit'), page.indexOf('function scratchBuyAct'));

test('scratch coat: no pixel readback, interpolated stroke, rAF-throttled bar', () => {
  assert.ok(!coat.includes('getImageData'), 'getImageData forces a sync GPU readback = the jump');
  assert.ok(coat.includes('getCoalescedEvents'), 'use coalesced pointer points');
  assert.ok(coat.includes("g.lineCap='round'") && coat.includes('g.lineTo(x,y)'), 'stroke segments, no dotted gaps');
  assert.ok(coat.includes('requestAnimationFrame(paint)'), 'bar updates throttled to frames');
  assert.ok(coat.includes('new Uint8Array(cols*rows)'), 'progress from coarse grid mask');
  assert.equal((coat.match(/getBoundingClientRect/g) || []).length, 1, 'rect cached on pointerdown, not per move');
  assert.ok(page.includes("transform:scaleX(0)") && !page.includes('transition:width .15s'), 'bar animates transform, not layout width');
  assert.ok(page.includes('grid-template-rows:repeat(3,54px)'), 'fixed row height, no layout jump');
});

test('scratch coat survives DOM rebuilds; refresh deferred while pointer is down', () => {
  assert.ok(page.includes("GAMEUI.scratchCv.dataset.sid===String(sc.sid)"), 'same card reuses its canvas node (bitmap kept)');
  assert.ok(coat.includes('if(cv.dataset.init)return'), 're-appended canvas is not repainted');
  assert.ok(page.includes('if(GAMEUI.scratchDown){setTimeout(gameRefresh,400);return}'));
  assert.ok(page.includes('if(GAMEUI.scratchDown){setTimeout(lifeRefreshMarketUI,400);return}'));
});

test('claim pending does not repaint a fresh coat; failure restores the scratched canvas', () => {
  const claim = page.slice(page.indexOf('async function scratchClaim'), page.indexOf('function scratchCoatInit'));
  assert.ok(claim.includes('GAMEUI.scratchClaiming=sc.sid'), 'claim marks the card as revealing before waiting on the server');
  assert.ok(!/scratchDown=false;GAMEUI\.scratchCv=null/.test(claim), 'coat reference is not cleared before the server replies (that rebuilt a full coat)');
  assert.ok(claim.includes('finally{if(!ok)GAMEUI.scratchClaiming=null}'), 'failed claim clears the revealing flag so the scratched canvas comes back');
  assert.ok(page.includes('const claiming=GAMEUI.scratchClaiming===sc.sid'), 'view knows a reveal is in flight');
  assert.ok(page.includes('if(!claiming){let cv=GAMEUI.scratchCv'), 'no new coat canvas is created while revealing');
});

test('grid-mask progress: a few scribble rows reach the 55% reveal, one dot does not', () => {
  const w = 340, h = 194, R = 26, CELL = 10, cols = Math.ceil(w / CELL), rows = Math.ceil(h / CELL);
  const mask = new Uint8Array(cols * rows); let cleared = 0, last = null;
  const mark = (x, y) => {
    for (let cy = Math.max(0, Math.floor((y - R) / CELL)); cy <= Math.min(rows - 1, Math.floor((y + R) / CELL)); cy++)
      for (let cx = Math.max(0, Math.floor((x - R) / CELL)); cx <= Math.min(cols - 1, Math.floor((x + R) / CELL)); cx++) {
        const i = cy * cols + cx; if (mask[i]) continue;
        const dx = cx * CELL + CELL / 2 - x, dy = cy * CELL + CELL / 2 - y;
        if (dx * dx + dy * dy <= R * R) { mask[i] = 1; cleared++; }
      }
  };
  const stroke = (x, y) => {
    const steps = last ? Math.max(1, Math.ceil(Math.hypot(x - last[0], y - last[1]) / 8)) : 1;
    for (let i = 0; i <= steps; i++) mark(last ? last[0] + (x - last[0]) * i / steps : x, last ? last[1] + (y - last[1]) * i / steps : y);
    last = [x, y];
  };
  stroke(170, 97);
  assert.ok(cleared / (cols * rows) < 0.1, 'single tap stays well under reveal');
  for (const y of [30, 80, 130, 180]) { last = null; stroke(10, y); stroke(330, y); }
  assert.ok(cleared / (cols * rows) >= 0.55, 'scribbling across reaches reveal, got ' + Math.round(cleared / (cols * rows) * 100) + '%');
});

test('danger zone counts unchanged', () => {
  const count = re => (page.match(re) || []).length;
  for (const [p, n] of [['fit(', 42], ['setBounds', 2], ['through', 20], ['poll(', 6], ['setInterval', 52], ['resize', 12], ['unhandledrejection', 1]])
    assert.equal(count(new RegExp(p.replace(/[()]/g, '\\$&'), 'g')), n, p);
});

test('mobile scratch coat survives DOM rebuilds and claim pending (same fix as desktop)', () => {
  const mob = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
  assert.ok(mob.includes('scratchCv:null,scratchClaiming:null'), 'mobile tracks coat canvas + revealing state');
  assert.ok(mob.includes("GS.scratchCv.dataset.sid===String(sc.sid)"), 'same card reuses its canvas node (bitmap kept)');
  assert.ok(mob.includes('if(!sc.done&&!claiming){let cv=GS.scratchCv'), 'no new coat canvas is created while revealing');
  const setup = mob.slice(mob.indexOf('function setupScratchM'), mob.indexOf('setInterval(()=>{if(tab===\'mk\''));
  assert.ok(setup.includes('GS.scratchCv=cv;if(cv._ready)return'), 're-appended canvas is not repainted');
  assert.ok(setup.includes("const barI=cv.parentElement?.nextElementSibling?.querySelector?.('i')"),
    'progress bar looked up live, not captured from a discarded DOM round');
  assert.ok(mob.includes("fill.style.transform='scaleX('+(claiming?1:Math.min(1,(GS.scratchPct||0)/.38))+')'"),
    'rebuilt bar restores scratched progress instead of resetting to zero');
  const claim = mob.slice(mob.indexOf('async function claimScratchM'), mob.indexOf('function setupScratchM'));
  assert.ok(claim.indexOf('GS.scratchClaiming=sc.sid') < claim.indexOf('await gameActM'),
    'claim marks revealing before gameActM re-renders (that rebuilt a full coat)');
  assert.ok(claim.indexOf('ok=true') < claim.indexOf('GS.scratchCv=null'),
    'coat reference cleared only after the server confirms');
  assert.ok(claim.includes('finally{if(!ok)GS.scratchClaiming=null}'),
    'failed claim clears revealing flag so the scratched canvas comes back');
  assert.ok(mob.includes('if(r.scratch?.sid!==prevSid)'), 'fetchGame only resets coat when the card actually changes');
});

test('scratch coat: premium ivory matte, unified desktop+mobile, fat brush, low threshold', () => {
  const mob = fs.readFileSync(path.join(__dirname, '..', 'mobile.html'), 'utf8');
  for (const src of [page, mob]) {
    assert.ok(src.includes("addColorStop(0,'#f8f3ec')") && src.includes("'#e9ddcd'"), 'warm ivory matte coat');
    assert.ok(src.includes('strokeRect(10.5,10.5') && src.includes('strokeRect(15.5,15.5'), 'double hairline frame');
    assert.ok(src.includes('"Songti SC"') && src.includes("letterSpacing='7px'"), 'serif, wide-tracked label');
    for (const ugly of ['#e9b44c', '#c9ccd4', '#fff6e6', '#efc493', '#cbb59a'])
      assert.ok(!src.includes(ugly), 'no tacky gold/brown/silver coat color left: ' + ugly);
  }
  assert.ok(mob.includes('ctx.lineWidth=68'), 'fat finger brush');
  assert.ok(mob.includes('GS.scratchPct>=.38'), 'reveal at 38%, not 55%');
  assert.ok(mob.includes('.scratch-cv{') && mob.includes('touch-action:none'), 'no scroll hijack while scratching');
  assert.ok(mob.includes("e.preventDefault();GS.scratchDown=true"), 'pointerdown claimed immediately');
});
