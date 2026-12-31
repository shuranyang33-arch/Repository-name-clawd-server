const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const m=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8'),k=m.slice(m.indexOf('/*KEYPAL*/'),m.indexOf('/*/KEYPAL*/'));
test('typing buddy stays on this page: nothing typed is stored or sent, and it can be switched off',()=>{
  assert.ok(k.length>500);assert.doesNotMatch(k,/req\(|send\(|svMutate|fetch\(|console\./);assert.equal((k.match(/ls\.set/g)||[]).length,0);
  assert.match(m,/ls\.set\('keypal',!kpOn\(\)\)/);assert.match(k,/if\(!kpOn\(\)\)return/);
  assert.match(m,/keyPal\(\$\('dmInp'\)\);keyPal\(\$\('inp'\)\)/);assert.match(m,/\.kp\{[^}]*pointer-events:none/);
});
