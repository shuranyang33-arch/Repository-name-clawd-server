const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
for(const f of ['clawd2/index.html','mobile.html']){
 const html=fs.readFileSync(path.join(__dirname,'..',f),'utf8');
 test(f+' one-click strip keeps whole character, removes outfits',()=>{
  assert.match(html,/function stripOutfits\(look\)/);
  assert.match(html,/if\(k==='b'\)continue;delete cx\[k\]/);
  assert.match(html,/一键脱掉装扮','🧹 Remove all outfits','🧹 Alle Outfits ausziehen'/);
 });
}
test('desktop button wired',()=>{const h=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');assert.match(h,/st\.onclick=\(\)=>unwearAll\(\)/)});
test('mobile button wired',()=>{const h=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');assert.match(h,/id="crStrip"/);assert.match(h,/\$\('crStrip'\)\.onclick/)});
test('switching to whole character auto-strips outfits (desktop+mobile)',()=>{const d=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');assert.match(d,/if\(it\.k==='b'\)LOOK=stripOutfits\(LOOK\)/);const m=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');assert.match(m,/art\.k==='b'\?stripOutfits\(l\)/)});
