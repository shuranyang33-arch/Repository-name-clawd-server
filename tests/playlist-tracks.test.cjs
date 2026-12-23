const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
const srv=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
/* 江月 2026-12-23：网易云歌单不止十首，外链播放器只给前 10 首。
   服务器 /pl/tracks 拉 trackIds + 歌曲详情，客户端自绘完整列表，点歌切单曲嵌入。 */
test('tracks server: /pl/tracks numeric-only, cached, rate-limited',()=>{
  assert.ok(srv.includes("p === '/pl/tracks'"),'endpoint exists');
  assert.ok(/pl\/tracks[\s\S]{0,600}\^\\d\{1,15\}\$/.test(srv),'only numeric playlist id');
  assert.ok(srv.includes('api/v6/playlist/detail?id='),'fetches playlist detail for trackIds');
  assert.ok(srv.includes('trackIds'),'uses full trackIds, not the 10 embedded tracks');
  assert.ok(srv.includes('api/song/detail?ids='),'fetches song names/artists in chunks');
  assert.ok(srv.includes('plTracksCache'),'caches per playlist');
  assert.ok(/slice\(0, 500\)/.test(srv),'caps track count');
});
for(const [name,src] of [['desktop',html],['mobile',mob]]){
  test('tracks '+name+': self-drawn full list, click switches single-song embed',()=>{
    assert.ok(src.includes('function pomoNeteaseBlk('),'track list block exists');
    assert.ok(src.includes("'/pl/tracks?id='+pid"),'fetches tracks from server');
    assert.ok(src.includes('outchain/player?type=2&id='),'single-song embed on click');
    assert.ok(src.includes('outchain/player?type=0&id='+''),'fallback to playlist embed when fetch fails');
    assert.ok(src.includes('ne-track'),'track rows rendered');
    assert.ok(src.includes("t.fee===1"),'VIP songs badged');
    assert.ok(src.includes("el('a','ne-open'"),'VIP songs get a go-to-NetEase button');
    assert.ok(src.includes("a.href='https://music.163.com/song?id='+t.id"),'button opens that song page in NetEase');
    assert.ok(src.includes("a.target='_blank'")&&src.includes("a.rel='noopener'"),'opens externally, no opener leak');
    assert.ok(src.includes('↗ 网易云'),'button labelled in Chinese');
    assert.ok(!src.includes("el('button','ne-track'"),'row is a div so the link is not nested in a button');
    assert.ok(src.includes('点哪首播哪首'),'tells user to tap any song');
    assert.ok(!src.includes('只给前 10 首，VIP'),'old 10-song limit note removed');
  });
}
