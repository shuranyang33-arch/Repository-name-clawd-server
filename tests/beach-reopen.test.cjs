const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('beach: clicking pet while beachcombing opens scene, never recall dialog',()=>{
  assert.match(html,/if\(beachTrip\(\)\|\|OUT\.beachSeen\|\|OUT\.party\|\|OUT\.with\)\{beachSceneOpen\(\);return\}/);
  assert.match(html,/\$\('brHome'\)\.onclick=\(\)=>\{const un=!!OUT\?\.unlimited;beachSceneClose\(false\);plazaBack\(!un\)\}/); // 不限时回家正常结算
});
test('beach: stale recall dialog does not block reopening scene',()=>{
  assert.match(html,/function beachSceneOpen\(\)\{if\(!beachTrip\(\)\)return;if\(asking&&\$\('ask'\)\.classList\.contains\('recall'\)/);
});
