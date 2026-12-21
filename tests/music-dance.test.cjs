const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mobile=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
function load(){
const seg=html.split('/*POMO*/')[1].split('/*/POMO*/')[0];
const store={_:{},get(k,d){return k in this._?this._[k]:d},set(k,v){this._[k]=v}};
const classes=new Set();const vars={};
const pet={classList:{add:c=>classes.add(c),remove:(...cs)=>cs.forEach(c=>classes.delete(c)),contains:c=>classes.has(c)},
style:{setProperty:(k,v)=>{vars[k]=v},removeProperty:k=>{delete vars[k]}}};
const said=[];const HM={coins:100,pomo:{}};
const fn=new Function('L3','store','sample','noAI','sysText','PKEY','HM','say','moment','heart','tab','mode','buildHome','pet','wake','stopWalk','srvSaveSoon','bsrv',
seg+';return{pomoClean,pomoState,danceStart,danceStop,danceGuessStyle,danceAutoPlay,danceTap,getDANCE:()=>DANCE,getTAP:()=>DANCE_TAP}');
const api=fn((a,b,c)=>a,store,null,()=>true,()=>'SYS','genki',HM,t=>said.push(t),()=>{},()=>{},'home','pet',()=>{},pet,()=>{},()=>{},()=>{},()=>'https://xiaoqian.app');
return{api,classes,said,vars,HM};
}
test('dance: four styles start/stop, bubble line, classes clean',()=>{
const{api,classes,said}=load();
for(const st of['conduct','glow','disco','swing']){
api.danceStart(st,false);
assert.equal(api.getDANCE().style,st);
assert.equal(api.getDANCE().bpm,0);
assert.ok(classes.has('mdance-'+st));
assert.equal([...classes].filter(c=>c.startsWith('mdance-')).length,1);
}
assert.ok(said.some(t=>t.includes('🎵')));
api.danceStop(true);
assert.equal(api.getDANCE().style,'');
assert.equal([...classes].filter(c=>c.startsWith('mdance-')).length,0);
api.danceStart('junk',false);
assert.equal(api.getDANCE().style,'swing');
});
test('dance: auto switch default on, explicit off kept, style remembered',()=>{
const{api}=load();
assert.equal(api.pomoClean({}).danceAuto,true);
assert.equal(api.pomoClean({danceAuto:false}).danceAuto,false);
assert.equal(api.pomoClean({}).danceStyle,'swing');
assert.equal(api.pomoClean({danceStyle:'disco'}).danceStyle,'disco');
assert.equal(api.pomoClean({danceStyle:'x'}).danceStyle,'swing');
assert.match(mobile,/danceAuto:p\.danceAuto!==false/);
});
test('dance: guess style from playlist name/platform',()=>{
const{api}=load();
assert.equal(api.danceGuessStyle('🎹 安静钢琴','https://open.spotify.com/playlist/37i9dQZF1DX4sWSpwq3LiO'),'conduct');
assert.equal(api.danceGuessStyle('Classical Piano','https://music.apple.com/us/playlist/classical-piano/pl.123'),'conduct');
assert.equal(api.danceGuessStyle('☕ lofi 专注','https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn'),'glow');
assert.equal(api.danceGuessStyle('rainy chill night','https://music.163.com/playlist?id=1'),'glow');
assert.equal(api.danceGuessStyle('EDM 蹦迪派对','https://y.qq.com/n/ryqq/playlist/1'),'disco');
assert.equal(api.danceGuessStyle('Rock 快歌','https://www.youtube.com/playlist?list=x'),'disco');
assert.equal(api.danceGuessStyle('我的收藏','https://open.spotify.com/playlist/37i9dQZF1DX8Uebhn9wzrS'),'swing');
});
test('dance: auto play guesses, manual overrides, off means no auto',()=>{
const{api,HM}=load();
HM.pomo={playlists:[{n:'lofi rain',u:'https://music.163.com/playlist?id=9'}],playlist:'https://music.163.com/playlist?id=9'};
assert.equal(api.danceAutoPlay('https://music.163.com/playlist?id=9'),'glow');
assert.equal(api.getDANCE().auto,true);
api.danceStart('disco',false); /* 手动覆盖 */
assert.equal(api.getDANCE().style,'disco');assert.equal(api.getDANCE().auto,false);
HM.pomo.danceAuto=false;api.danceStop(false);
assert.equal(api.danceAutoPlay('https://music.163.com/playlist?id=9'),'');
assert.equal(api.getDANCE().style,'');
});
test('dance: tap 4 beats sets BPM and animation period, clamped 50-180',()=>{
const{api,vars}=load();
api.danceStart('swing',false);
assert.deepEqual(api.danceTap(1000),{count:1,bpm:0});
assert.deepEqual(api.danceTap(1500),{count:2,bpm:0});
assert.deepEqual(api.danceTap(2000),{count:3,bpm:0});
assert.deepEqual(api.danceTap(2500),{count:4,bpm:120});
assert.equal(api.getDANCE().bpm,120);
assert.equal(vars['--mdur'],'1.000s'); /* swing 2 拍 × 60/120 */
assert.equal(vars['--mnote'],'0.500s');
/* 太快钳到 180，太慢钳到 50 */
api.danceStop(false);
[0,100,200,300].forEach(t=>api.danceTap(10000+t));
assert.equal(api.getDANCE().bpm,180);
api.danceStop(false);
[0,2400,4800,7200].forEach(t=>api.danceTap(20000+t));
assert.equal(api.getDANCE().bpm,50);
/* 停顿太久重新数 */
api.danceStop(false);api.danceTap(40000);
assert.deepEqual(api.danceTap(44000),{count:1,bpm:0});
});
test('dance: UI hooks, trilingual, danger counts',()=>{
assert.match(html,/pomoDanceBlk\(p,rerender\)/);
assert.match(html,/💃 跳舞/);assert.match(html,/💃 Dance/);assert.match(html,/💃 Tanzen/);
assert.match(html,/古典指挥/);assert.match(html,/荧光棒/);assert.match(html,/蹦迪/);assert.match(html,/摇摆舞/);
assert.match(html,/Dirigieren/);assert.match(html,/Leuchtstab/);
assert.match(html,/播歌单时自动跳舞/);
assert.match(html,/Dance automatically when a playlist plays/);
assert.match(html,/Automatisch tanzen, wenn eine Playlist läuft/);
assert.match(html,/👏 点节拍/);assert.match(html,/👏 Tap beat/);assert.match(html,/👏 Takt tippen/);
assert.match(html,/danceAutoPlay\(p\.playlist\)/);
assert.match(html,/danceAutoPlay\(it\.u,it\.n\)/);
assert.match(html,/if\(DANCE\.auto\)danceStop\(false\)/);
const count=re=>(html.match(re)||[]).length;
assert.equal(count(/through/g),19);
assert.equal(count(/setBounds/g),2);
assert.equal(count(/fit\(\)/g),37);
assert.equal(count(/poll/g),28);
assert.equal(count(/resize/g),9);
assert.equal(count(/setInterval/g),50);
});
