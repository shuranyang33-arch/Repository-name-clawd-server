const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
function load(){
const seg=html.split('/*POMO*/')[1].split('/*/POMO*/')[0];
const store={_:{},get(k,d){return k in this._?this._[k]:d},set(k,v){this._[k]=v}};
const fn=new Function('L3','store','sample','noAI','sysText','PKEY','HM','say','moment','heart','tab','mode','buildHome',
seg+';return{pomoClean}');
return fn((a,b,c)=>a,store,null,()=>true,()=>'SYS','tsun',{coins:100},()=>{},()=>{},()=>{},'home','pet',()=>{});
}
test('fold: plOpen remembered in pomo state, default collapsed',()=>{
const api=load();
assert.equal(api.pomoClean({}).plOpen,false);
assert.equal(api.pomoClean({plOpen:false}).plOpen,false);
assert.equal(api.pomoClean({plOpen:true}).plOpen,true);
});
test('fold+beauty: card header chevron, folded one-line current+play, platform dots, desktop+mobile',()=>{
for(const s of[html,mob]){
assert.match(s,/pomo-mhead/);assert.match(s,/aria-expanded/);
assert.match(s,/收起歌单/);assert.match(s,/展开歌单/);
assert.match(s,/pomo-mnow/);assert.match(s,/▶ 播放/);assert.match(s,/还没选歌单/);
assert.match(s,/pomo-dot k-/);assert.match(s,/\.pomo-dot\.k-spotify/);assert.match(s,/\.pomo-dot\.k-bilibili/);
assert.match(s,/pomo-mbody/);assert.match(s,/pomo-mgroup/);assert.match(s,/pomo-openbtn/);

}
assert.match(html,/plOpen:p\.plOpen===true/);assert.match(html,/q\.plOpen=!\s*\(q\.plOpen===true\)/);
assert.match(mob,/p\.autoOpen,p\.plOpen\]\)/); // 手机渲染签名含折叠状态，切换会刷新
});
