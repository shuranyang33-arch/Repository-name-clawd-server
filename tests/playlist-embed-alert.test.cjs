const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
/* 江月 2026-12-23：网易云嵌入播放器播不了（版权/VIP/地区）时在 iframe 里 alert「资源加载失败」，
   Electron 弹窗标题是小钳，看着像小钳坏了。iframe 必须 sandbox 且不给 allow-modals，弹窗才出不来；
   同时给醒目的「打开完整版」和友好说明。桌面+手机两处都要。 */
for(const [name,src] of [['desktop',html],['mobile',mob]]){
  test('embed-alert '+name+': iframe sandboxed without allow-modals',()=>{
    const m=src.match(/setAttribute\('sandbox','([^']+)'\)/);
    assert.ok(m,'sandbox attribute present');
    assert.ok(!/allow-modals/.test(m[1]),'no allow-modals: embedded player cannot alert');
    assert.ok(/allow-scripts/.test(m[1])&&/allow-same-origin/.test(m[1]),'player scripts/storage still work');
    assert.ok(/allow-forms/.test(m[1]),'allow-forms required: without it NetEase playlist loads empty and silent (verified 2026-12-23)');
  });
  test('embed-alert '+name+': friendly fallback note + loading hint',()=>{
    assert.ok(src.includes('版权/VIP/地区限制'),'explains why a song may not play');
    assert.ok(src.includes('点哪首播哪首'),'full track list replaces the 10-song embed limit');
    assert.ok(src.includes('播放器加载中'),'loading hint while player loads');
    assert.ok(/f\.onload=\(\)=>ld\.remove\(\)/.test(src),'loading hint clears on load');
  });
}
