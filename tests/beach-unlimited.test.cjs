const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mobile=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
const server=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
test('beach unlimited: manual beachcombing has no energy gate or deduction',()=>{
  assert.doesNotMatch(html,/function energy\(\)/);
  assert.doesNotMatch(html,/energy\(\)<1/);
  assert.doesNotMatch(html,/HM\.en=energy\(\)-1/);
  assert.match(html,/async function goComb\(\)\{if\(OUT\)\{say\(T\('我已经在外面啦'\),1600\);return\}if\(!await matchDepartOK\(\)\)return;/);
});
test('beach unlimited: button and menu only disabled while already out',()=>{
  assert.match(html,/\{label:T\('现在去赶海 🌊'\),enabled:!OUT,click:\(\)=>goComb\(\)\}/);
  assert.match(html,/const g=el\('button','hb go',T\('现在去赶海'\)\);g\.type='button';g\.disabled=!!OUT;/);
  assert.doesNotMatch(html,/⚡'\.repeat\(en\)/);
});
test('beach unlimited: help copy says no limit in zh/en/de, no fake energy copy',()=>{
  assert.match(html,/想去就去，不限次数。/);
  assert.match(html,/Go whenever you like, no limit\./);
  assert.match(html,/Gehen, wann du willst, ohne Limit\./);
  assert.doesNotMatch(html,/体力 3 格|体力每 10 分钟|跑不动了/);
});
test('beach unlimited: auto rhythm and daily gift cap untouched; mobile has no manual gate',()=>{
  assert.match(html,/const dur=\(manual\?20\+Math\.random\(\)\*15:35\+Math\.random\(\)\*40\)\*1000/);
  assert.match(server,/每人每天最多领 3 次/);
  assert.doesNotMatch(mobile,/HM\.en\b|goComb/);
});
