const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
const srv=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
function load(){
  const seg=html.split('/*POMO*/')[1].split('/*/POMO*/')[0];
  const store={_:{},get(k,d){return k in this._?this._[k]:d},set(k,v){this._[k]=v}};
  const fn=new Function('L3','store','sample','noAI','sysText','PKEY','HM','say','moment','heart','tab','mode','buildHome',
    seg+';return{pomoClean,pomoEmbed,pomoExtract,pomoKind,POMO_PRESETS}');
  return fn((a,b,c)=>a,store,null,()=>true,()=>'SYS','tsun',{coins:100},()=>{},()=>{},()=>{},'home','pet',()=>{});
}
test('playlist-easy: whole share text extracts spotify link',()=>{
  const api=load();
  assert.equal(api.pomoExtract('听听这个歌单 https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO?si=abc123 好听'),
    'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO');
  assert.equal(api.pomoExtract('https://open.spotify.com/intl-de/album/4atJhjFDG3cj1vDj6Hz9MA?si=x'),
    'https://open.spotify.com/album/4atJhjFDG3cj1vDj6Hz9MA');
  assert.equal(api.pomoExtract('spotify:track:1XRcyd3dHoeHgelMGciumG'),
    'https://open.spotify.com/track/1XRcyd3dHoeHgelMGciumG');
});
test('playlist-easy: netease share text, short link, junk',()=>{
  const api=load();
  assert.equal(api.pomoExtract('分享歌单 https://music.163.com/playlist?id=3778678&userid=1 快来听'),
    'https://music.163.com/playlist?id=3778678');
  assert.equal(api.pomoExtract('https://y.music.163.com/m/playlist?id=123456'),
    'https://music.163.com/playlist?id=123456');
  assert.equal(api.pomoExtract('分享 https://163cn.tv/AbC123 (@网易云音乐)'),'https://163cn.tv/AbC123');
  assert.equal(api.pomoExtract('随便一段话没有链接'),'');
  assert.equal(api.pomoExtract('https://evil.example/playlist/37i9dQZF1DX4sWSpwq3LiO'),'');
});
test('playlist-easy: clean normalizes stored share text, drops short/junk',()=>{
  const api=load();
  assert.equal(api.pomoClean({playlist:'整段 https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO?si=x 文字'}).playlist,
    'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO');
  assert.equal(api.pomoClean({playlist:'https://163cn.tv/AbC123'}).playlist,''); // 短链展开后才存
  assert.equal(api.pomoClean({playlist:'junk'}).playlist,'');
});
test('playlist-easy: presets are spotify playlists, desktop+mobile+server wired',()=>{
  const api=load();
  assert.equal(api.POMO_PRESETS.length,3);
  for(const x of api.POMO_PRESETS){assert.match(x[3],/^https:\/\/open\.spotify\.com\/playlist\/[A-Za-z0-9]{22}$/);assert.equal(api.pomoKind(x[3]),'spotify');assert.equal(api.pomoEmbed(x[3]),null)} // 预置 Spotify 点开完整版，不嵌预览
  assert.match(html,/pomo-presets/);assert.match(html,/粘新歌单的分享文字/);assert.match(html,/onpaste/);
  assert.match(mob,/POMO_PRESETS_M/);assert.match(mob,/pomoExtractM/);assert.match(mob,/粘新歌单的分享文字/);assert.match(mob,/onpaste/);
  assert.match(srv,/\/pl\/resolve/);assert.match(srv,/163cn\\\.tv/);assert.match(srv,/plRate/);
});
