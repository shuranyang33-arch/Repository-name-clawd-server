const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const m=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8'),k=m.slice(m.indexOf('/*KEYPAL*/'),m.indexOf('/*/KEYPAL*/'));
test('typing buddy stays on this page: nothing typed is stored or sent, and it can be switched off',()=>{
  assert.ok(k.length>500);assert.doesNotMatch(k,/req\(|send\(|svMutate|fetch\(|console\./);assert.equal((k.match(/ls\.set/g)||[]).length,0);
  assert.match(m,/ls\.set\('keypal',!kpOn\(\)\)/);assert.match(k,/if\(!kpOn\(\)\)return/);
  assert.match(m,/keyPal\(\$\('dmInp'\)\);keyPal\(\$\('inp'\)\)/);assert.match(m,/\.kp\{[^}]*pointer-events:none/);
});
test('desktop typing buddy: same promise, only its own input box',()=>{
  const d=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8'),k=d.slice(d.indexOf('/*KEYPAL*/'),d.indexOf('/*/KEYPAL*/'));
  assert.ok(k.length>500);assert.doesNotMatch(k,/room|fetch\(|desktop\.|store\.set|keydown|console\./);assert.match(k,/if\(!kpOn\(\)\)return/);assert.match(d,/store\.set\('clawd-keypal',!kpOn\(\)\)/);assert.match(d,/\.kp\{[^}]*pointer-events:none/);
});
