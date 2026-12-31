const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const m=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8'),k=m.slice(m.indexOf('/*KEYPAL*/'),m.indexOf('/*/KEYPAL*/'));
test('typing buddy stays on this page: nothing typed is stored or sent, and it can be switched off',()=>{
  assert.ok(k.length>500);assert.doesNotMatch(k,/req\(|send\(|svMutate|fetch\(|console\./);assert.equal((k.match(/ls\.set/g)||[]).length,0);
  assert.match(m,/ls\.set\('keypal',KP_H/);assert.match(k,/if\(!kpOn\(\)\)return/);
  assert.match(m,/keyPal\(\$\('dmInp'\)\);keyPal\(\$\('inp'\)\)/);assert.match(m,/\.kp\{[^}]*pointer-events:none/);
});
test('desktop typing buddy: same promise, only its own input box',()=>{
  const d=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8'),k=d.slice(d.indexOf('/*KEYPAL*/'),d.indexOf('/*/KEYPAL*/'));
  assert.ok(k.length>500);assert.doesNotMatch(k,/room|fetch\(|desktop\.|store\.set|keydown|console\./);assert.match(k,/if\(!kpOn\(\)\)return/);assert.match(d,/store\.set\('clawd-keypal',KP_H/);assert.match(d,/\.kp\{[^}]*pointer-events:none/);
});
test('hands: crabs keep claws, drawn characters get hands in their own colour, both pages agree',()=>{
  const vm=require('node:vm'),d=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8'),cut=s=>s.slice(s.indexOf('/*KPHAND*/'),s.indexOf('/*/KPHAND*/'));
  assert.equal(cut(m),cut(d));const H=vm.runInNewContext(cut(m)+';({kpHand,kpColor,kpNorm})',{L3:a=>a,Map,Math,Number,parseInt});
  assert.equal(H.kpHand('auto',false),'claw');assert.equal(H.kpHand('auto',true),'hand');assert.equal(H.kpHand('paw',true),'paw');assert.equal(H.kpNorm(true),'auto');assert.equal(H.kpNorm(false),false);
  const p=[];for(let y=0;y<10;y++)for(let x=0;x<10;x++)p.push([x,y,x===0||x===9?'#26232b':x<3||x>6?'#ffffff':'#4f7fd9']);
  assert.equal(H.kpColor(p,'#d97757'),'#ffffff');assert.equal(H.kpColor([],'#d97757'),'#d97757');assert.equal(H.kpColor([[0,0,'#111111'],[1,0,'#111111']],'#d97757'),'#111111');
});
test('artwork action buttons do not share a class with the sea scene (it stretched them)',()=>{
  const d=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8');assert.doesNotMatch(d,/el\('button','sea'/);assert.match(d,/\.mine button\.sbtn\{/);
});
