const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
function load(){
  const seg=html.split('/*POMO*/')[1].split('/*/POMO*/')[0];
  const store={_:{},get(k,d){return k in this._?this._[k]:d},set(k,v){this._[k]=v}};
  const fn=new Function('L3','store','sample','noAI','sysText','PKEY','HM','say','moment','heart','tab','mode','buildHome',
    seg+';return{pomoClean,pomoPlAdd,POMO_PL_MAX}');
  return fn((a,b,c)=>a,store,null,()=>true,()=>'SYS','tsun',{coins:100},()=>{},()=>{},()=>{},'home','pet',()=>{});
}
const A='https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO';
const B='https://music.163.com/playlist?id=3778678';
test('multi: old single playlist migrates into list',()=>{
  const api=load();const p=api.pomoClean({playlist:A});
  assert.equal(p.playlist,A);assert.equal(p.playlists.length,1);assert.equal(p.playlists[0].u,A);
  assert.match(p.playlists[0].n,/安静钢琴/);
});
test('multi: add several, tap-to-play current, dedupe, cap 8',()=>{
  const api=load();const q=api.pomoClean({playlist:A});
  assert.equal(api.pomoPlAdd(q,B),true);assert.equal(q.playlist,B);assert.equal(q.playlists.length,2);
  assert.equal(api.pomoPlAdd(q,A),true);assert.equal(q.playlist,A);assert.equal(q.playlists.length,2); // 已存的点一下就播，不重复加
  for(let i=0;i<10;i++)api.pomoPlAdd(q,'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3Li'+i);
  assert.equal(q.playlists.length,api.POMO_PL_MAX);
  assert.equal(api.pomoPlAdd(q,'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3ZZZ'),false); // 存满拒绝
});
test('multi: clean drops junk/dupes, keeps names, current falls back to first',()=>{
  const api=load();
  const p=api.pomoClean({playlist:'',playlists:[{n:'我的最爱',u:B},{n:'重复',u:B},{n:'坏',u:'https://evil.example/x'},{u:A}]});
  assert.equal(p.playlists.length,2);assert.equal(p.playlists[0].n,'我的最爱');
  assert.equal(p.playlist,B);
  const empty=api.pomoClean({playlist:'',playlists:[]});
  assert.equal(empty.playlist,'');assert.equal(empty.playlists.length,0); // 全删不复活
});
test('multi: input not prefilled with old link (change-playlist root cause), desktop+mobile wired',()=>{
  assert.doesNotMatch(html,/inp\.value=p\.playlist/);
  assert.doesNotMatch(mob,/inp\.value=p\.playlist/);
  assert.match(html,/pomo-plist/);assert.match(html,/pomoPlAdd/);assert.match(html,/我的歌单/);
  assert.match(mob,/pomo-plist/);assert.match(mob,/pomoPlAddM/);assert.match(mob,/我的歌单/);
  assert.match(mob,/p\.playlists,p\.playlist/); // 手机签名含列表，改名/切换会重渲染
});
