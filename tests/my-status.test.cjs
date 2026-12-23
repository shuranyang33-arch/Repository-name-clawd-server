const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
test('my status: presets, manual priority, custom limit, presence',()=>{
assert.match(html,/ST_PRESETS/);
assert.match(html,/练琴中/);assert.match(html,/摸鱼中/);assert.match(html,/🟢 在线/);assert.match(html,/⛔ 勿扰/);assert.match(html,/function isDnd/);assert.match(html,/stbub/);
assert.match(html,/MYST\.mode==='manual'&&MYST\.txt\)return MYST\.txt/);
assert.match(html,/赶海中.*Beachcombing/);
assert.match(html,/专注中.*Focusing/);
assert.match(html,/听歌跳舞中.*Dancing to music/);
assert.match(html,/slice\(0,20\)/);
assert.match(html,/st:stNow/);
const srv=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
assert.match(srv,/presence\.st.*slice\(0, 40\)/);
});

test('auto status follows the actual panel tab, not merely an open panel',()=>{
const vm=require('node:vm');
const a=html.indexOf('function curStatus()'),b=html.indexOf('/* 朋友的状态是对方',a);
assert.ok(a>=0&&b>a);
const c=vm.createContext({});
vm.runInContext(`
let friends=[],MYST={mode:'auto',txt:''},OUT=null,DANCE={style:''},SCREEN=false,SCREEN_CAT='',SCREEN_CAT_AT=0;
let sleeping=false,LIFE={on:false},meeting=false,busy=false,mode='chat',tab='myhome',walking=false,visOn=true,IDLE={},PKEY='x';
const pomoState=()=>({phase:'idle'}),moodNow=()=>'ok',petName=p=>p.peer,T=x=>x,L3=x=>x;
${html.slice(a,b)}
globalThis.status=curStatus;globalThis.setTab=x=>{tab=x};globalThis.setMode=x=>{mode=x};
`,c);
assert.equal(c.status(),'🏠 在家');
c.setTab('home');assert.equal(c.status(),'🏖️ 在沙滩边');
c.setTab('pomo');assert.equal(c.status(),'⏱️ 在专注页');
c.setTab('rel');assert.equal(c.status(),'📖 在翻小本本');
c.setTab('dm');assert.equal(c.status(),'💌 在和朋友聊天');
c.setTab('solo');assert.equal(c.status(),'💬 在和主人聊天');
c.setTab('group');assert.equal(c.status(),'👥 在大厅聊天');
});
test('status translation table stays aligned in all three languages',()=>{
const vm=require('node:vm');const a=html.indexOf('const ST_L='),b=html.indexOf('let stNow',a);
const c=vm.createContext({});vm.runInContext(html.slice(a,b)+';globalThis.ST_L=ST_L;globalThis.v=stView',c);
assert.equal(c.ST_L.zh.length,c.ST_L.en.length);
assert.equal(c.ST_L.zh.length,c.ST_L.de.length);
assert.equal(c.v('🏠 在家','de'),'🏠 Zu Hause');
assert.equal(c.v('💬 Chatting with a friend','zh'),'💌 在和朋友聊天');
});

test('status cloud can be hidden, synced via cloud profile, friends stay visible',()=>{
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8');
assert.match(html,/body\.stcloud-hide #petst,body\.stcloud-hide \.bactor\[data-k="me"\] \.stbub\{display:none!important\}/);
assert.doesNotMatch(html,/body\.stcloud-hide \.fr \.frtag/);
assert.match(html,/function setStCloudHide\(on\)/);
assert.match(html,/🙈 不显示/);assert.match(html,/👁 显示云朵/);
assert.match(html,/stHide:!!MYST\.hide/);
assert.match(html,/typeof pr\.stHide==='boolean'.*MYST\.hide=pr\.stHide.*stCloudApply\(\)/s);
assert.match(html,/hide:!!MYST\.hide\};\n  store\.set\('clawd-myst',MYST\)/); // 改状态不丢隐藏开关
assert.match(mob,/d\.profile\.stHide=!!d\.profile\.stHide/);
assert.match(mob,/const stHideM=\(\)=>!!SV\.data\.profile\.stHide/);
assert.match(mob,/d\.profile\.stHide=!d\.profile\.stHide/);
assert.match(mob,/状态云朵：不显示/);
});
