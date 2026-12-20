const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
const srv=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
const main=fs.readFileSync(path.join(__dirname,'..','app','main.js'),'utf8');
function load(){
const seg=html.split('/*POMO*/')[1].split('/*/POMO*/')[0];
const store={_:{},get(k,d){return k in this._?this._[k]:d},set(k,v){this._[k]=v}};
const fn=new Function('L3','store','sample','noAI','sysText','PKEY','HM','say','moment','heart','tab','mode','buildHome',
seg+';return{pomoClean,pomoEmbed,pomoExtract,pomoKind,pomoOpenTarget,POMO_OPEN_ONLY}');
return fn((a,b,c)=>a,store,null,()=>true,()=>'SYS','tsun',{coins:100},()=>{},()=>{},()=>{},'home','pet',()=>{});
}
test('open-full: mainstream share text extracts (qq/apple/youtube/bilibili)',()=>{
const api=load();
assert.equal(api.pomoExtract('分享歌单 https://y.qq.com/n/ryqq/playlist/8659402345 快听'),
'https://y.qq.com/n/ryqq/playlist/8659402345');
assert.equal(api.pomoExtract('https://y.qq.com/n/ryqq/songDetail/003aQzNv4JcVd0?from=share'),
'https://y.qq.com/n/ryqq/songDetail/003aQzNv4JcVd0');
assert.equal(api.pomoExtract('https://i.y.qq.com/v8/playsong.html?songmid=003aQzNv4JcVd0&songid=1'),
'https://y.qq.com/n/ryqq/songDetail/003aQzNv4JcVd0');
assert.equal(api.pomoExtract('听 https://music.apple.com/de/playlist/ruhe/pl.u-abc123XYZ 好'),
'https://music.apple.com/de/playlist/ruhe/pl.u-abc123XYZ');
assert.equal(api.pomoExtract('https://music.apple.com/us/album/abbey-road/1441164426?i=1441164625&uo=4'),
'https://music.apple.com/us/album/abbey-road/1441164426?i=1441164625');
assert.equal(api.pomoExtract('https://music.youtube.com/playlist?list=PLabc123_-XYZ&si=q'),
'https://music.youtube.com/playlist?list=PLabc123_-XYZ');
assert.equal(api.pomoExtract('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabc123'),
'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
assert.equal(api.pomoExtract('https://youtu.be/dQw4w9WgXcQ?si=x'),'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
assert.equal(api.pomoExtract(' https://www.bilibili.com/video/BV1GJ411x7h7/?p=1 分享'),
'https://www.bilibili.com/video/BV1GJ411x7h7');
assert.equal(api.pomoExtract('https://b23.tv/BV1GJ411x7h7'),'https://www.bilibili.com/video/BV1GJ411x7h7');
assert.equal(api.pomoExtract('https://b23.tv/AbC123x'),'https://b23.tv/AbC123x'); // 不透明短链先展开再存
assert.equal(api.pomoClean({playlist:'https://b23.tv/AbC123x'}).playlist,'');
});
test('open-full: embed only full-playback platforms, preview-only open full version',()=>{
const api=load();
assert.equal(api.pomoEmbed('https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO'),null);
assert.equal(api.pomoEmbed('https://y.qq.com/n/ryqq/playlist/8659402345'),null);
assert.equal(api.pomoEmbed('https://music.apple.com/de/playlist/ruhe/pl.u-abc123'),null);
assert.match(api.pomoEmbed('https://music.163.com/playlist?id=3778678').src,/music\.163\.com\/outchain/);
assert.match(api.pomoEmbed('https://music.youtube.com/playlist?list=PLabc123').src,
/youtube-nocookie\.com\/embed\/videoseries\?list=PLabc123/);
assert.match(api.pomoEmbed('https://www.bilibili.com/video/BV1GJ411x7h7').src,
/player\.bilibili\.com\/player\.html\?bvid=BV1GJ411x7h7/);
const t=api.pomoOpenTarget('https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO');
assert.equal(t.kind,'spotify');assert.equal(t.openOnly,true);
assert.equal(t.uri,'spotify:playlist:37i9dQZF1DX4sWSpwq3LiO'); // uri 优先唤起应用
assert.equal(t.https,'https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO'); // https 回退
assert.deepEqual(api.POMO_OPEN_ONLY,['spotify','qq','apple']);
// 新平台歌单能存进列表、名字带平台
const p=api.pomoClean({playlist:'https://y.qq.com/n/ryqq/playlist/8659402345'});
assert.equal(p.playlist,'https://y.qq.com/n/ryqq/playlist/8659402345');
assert.match(p.playlists[0].n,/QQ音乐/);
});
test('open-full: autoOpen default on, can turn off, desktop+mobile+server+shell wired',()=>{
const api=load();
assert.equal(api.pomoClean({}).autoOpen,true);
assert.equal(api.pomoClean({autoOpen:false}).autoOpen,false);
for(const s of[html,mob]){
assert.match(s,/打开.*播完整版|播完整版/);
assert.match(s,/只能播一小段预览/);
assert.match(s,/开始专注时自动打开当前歌单/);
assert.match(s,/QQ音乐/);assert.match(s,/Apple Music/);assert.match(s,/Bilibili/);
assert.match(s,/frame-src https:\/\/music\.163\.com https:\/\/www\.youtube-nocookie\.com https:\/\/player\.bilibili\.com/);
}
assert.match(html,/pomoOpen\(p\.playlist\)/);assert.match(mob,/pomoOpenM\(p\.playlist\)/);
assert.match(srv,/163cn\\\.tv\|b23\\\.tv/);assert.match(srv,/bilibili\\\.com\\\/video/);
assert.match(main,/spotify:\(playlist\|album\|track\)/); // 外壳放行 spotify: 唤起应用（下个安装包生效）
});
