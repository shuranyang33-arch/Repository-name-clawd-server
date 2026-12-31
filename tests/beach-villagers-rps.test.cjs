const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const desk=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
const srv=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');

test('villagers move: vtgt always initialized, wander to shells, pick line',()=>{
  assert.match(desk,/let BR=\{pos:\{\},disp:\{\},vtgt:\{\}/);
  assert.match(desk,/if\(!BR\.vtgt\)BR\.vtgt=\{\}/);
  assert.match(desk,/BR\.vtgt\[k\]=it\?\{x:it\.x/);
  assert.match(desk,/brVillSay\(vi,'pick'\)/);
});
test('click villager selects and opens interact bar (poke/splash/photo/rps)',()=>{
  assert.match(desk,/BR\.sel=k;BR\.rpsOpen=false;const pos=BR\.pos\[k\]/);
  assert.match(desk,/function brSelPal\(\)\{if\(\(BR\.sel\|\|''\)\.startsWith\('v:'\)\)/);
  assert.match(desk,/m\.vill!=null\?'':btn\('carry'/);
  assert.match(desk,/石头剪刀布/);assert.match(desk,/Rock paper scissors/);assert.match(desk,/Schere Stein Papier/);
});
test('villager AI line: sample channel, personality prompt, budget+cooldown, template first, no private data',()=>{
  assert.match(desk,/function brVillSay\(vi,scene\)/);
  assert.match(desk,/clawd-vill-ai/);assert.match(desk,/st\.n>=12/);
  assert.match(desk,/Date\.now\(\)-brVillAiAt<20000/);
  assert.match(desk,/不要提主人或任何私事/);
  assert.match(desk,/brSayAt\('v:'\+vi,scene==='pick'\?'pick':scene,r\.ps,look,true\); \/\* 先模板立刻说/);
});
test('rps logic: rock beats scissors etc, villager instant +3 shells win',()=>{
  const m=desk.match(/function brRpsResult\(a,b\)\{return ([^}]+)\}/);assert.ok(m);
  const f=new Function('a','b','return '+m[1]);
  assert.equal(f(0,1),1);assert.equal(f(1,2),1);assert.equal(f(2,0),1);
  assert.equal(f(1,0),-1);assert.equal(f(2,2),0);
  assert.match(desk,/OUT\.picked=\(OUT\.picked\|0\)\+3/);
});
test('friend rps server-judged: pending req, prompt, 15s auto-pick',()=>{
  assert.match(srv,/'greet', 'rps'\]/);
  assert.match(srv,/act === 'rps'/);
  assert.match(srv,/rps: \{ a: pend\.choice, b: choice \}/);
  assert.match(srv,/act: 'rpsReq'/);
  assert.match(desk,/async function brRpsPrompt\(la\)/);
  assert.match(mob,/'vill'\)/);assert.match(mob,/k\[0\]==='v'\)\{if\(a\.tx==null/); /* 手机上的村民也自己走、自己捡 */assert.match(mob,/act==='rpsReq'/);
});
