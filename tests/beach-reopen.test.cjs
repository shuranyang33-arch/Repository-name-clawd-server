const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('beach: clicking pet while beachcombing opens scene, never recall dialog',()=>{
  assert.match(html,/beachTap:true/); // 按下先记拖动，松手轻点才开海滩，拖动不弹
  assert.match(html,/\$\('brHome'\)\.onclick=\(\)=>\{const un=!!OUT\?\.unlimited;beachSceneClose\(true\);plazaBack\(!un\)\}/); // 不限时回家正常结算
});
test('beach: stale recall dialog does not block reopening scene',()=>{
  assert.match(html,/function beachSceneOpen\(\)\{if\(!beachTrip\(\)\)return;if\(asking&&\$\('ask'\)\.classList\.contains\('recall'\)/);
});
test('beach: tap toggles beach and panel, opening the panel never stays hidden behind the beach',()=>{
  assert.match(html,/if\(beachOn\(\)\)setChat\(true\);else beachSceneOpen\(\)/);
  assert.match(html,/function setChat\(v\)\{if\(v&&beachOn\(\)\)beachSceneClose\(false\)/);
  assert.match(html,/id="brMenu"/);
});
