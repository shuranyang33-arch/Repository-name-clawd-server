const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
test('all non-job outings are beachcombing, visible in big beach',()=>{
  assert.match(html,/const beachTrip=\(\)=>!!OUT&&OUT\.job==null;/);
  assert.match(html,/OUT\.kind='beach'/);
  assert.doesNotMatch(html,/OUT\.kind=OUT\.p\?'plaza'/);
  assert.doesNotMatch(html,/'出去玩/);assert.doesNotMatch(mob,/出去玩/);
  assert.doesNotMatch(html,/广场/);assert.doesNotMatch(mob,/广场/);
});
test('meeting strangers and residents happens at the beach with party/villagers',()=>{
  assert.match(html,/OUT\.meet=\{\.\.\.palSnap\(p\),by:p\.by,peer:p\.peer\};OUT\.party=\[\{\.\.\.OUT\.meet\}\]/);
  assert.match(html,/if\(OUT\.res!=null&&!vs\.includes\(OUT\.res\)\)vs\.unshift\(OUT\.res\)/);
  assert.match(html,/out:OUT\?\(OUT\.job!=null\?'work':'comb'\)/);
});
test('old plaza trip save converts to beach, keeps met friend',()=>{
  assert.match(html,/if\(!OUT\.meet&&OUT\.p\)\{OUT\.meet=OUT\.p;OUT\.party=\[\{\.\.\.OUT\.meet\}\]\}delete OUT\.p/);
  assert.match(html,/if\(!o\.meet&&o\.p\)o\.meet=o\.p/);
  assert.match(html,/if\(o\.meet\)\{const mp=o\.meet;/);
});
test('mobile shows beach for old plaza presence, work stays work',()=>{
  assert.match(mob,/d\.presence\.out==='work'\?T\('💼 \{0\} 出门打工啦',ME\.p\):T\('🏖️ \{0\} 出门赶海啦',ME\.p\)/);
  assert.match(mob,/const deskSea=\(\)=>\{const o=deskPeer\(\)\?\.presence\?\.out;return!!o&&o!=='work'\}/); /* 旧版 plaza 状态也算在海滩，打工不算 */
  assert.doesNotMatch(mob,/出门玩啦/);
});
test('job and visit untouched',()=>{
  assert.match(html,/kind:'job',job:j/);
  assert.match(html,/一键串门/);
});
