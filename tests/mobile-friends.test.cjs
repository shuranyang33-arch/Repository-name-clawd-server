const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const mob=fs.readFileSync(path.join(__dirname,'..','mobile.html'),'utf8'),desk=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8'),srv=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
test('手机和电脑算出来的数字 ID 一样',()=>{
  const m=mob.match(/const numOfM=(id=>\{.*?\}),peerNum/)[1],d=desk.match(/function numOf\(id\)\{.*?\n/)[0],c=vm.createContext({});vm.runInContext(d+';this.a=numOf;this.b='+m,c);
  for(const id of['abcdef123456','0123456789abcdef0123','zzzzzzzz'])assert.equal(c.a(id),c.b(id));
});
test('手机能处理 req / ok / no，不再叫人去电脑上同意',()=>{
  assert.match(mob,/d\.fr==='req'\|\|d\.fr==='ok'\|\|d\.fr==='no'/);assert.ok(!mob.includes('去电脑小钳的「好友」页同意'));
});
test('专注状态只给互相加了好友的人',()=>{
  const b=srv.slice(srv.indexOf("m.t === 'focusGet'"),srv.indexOf("m.t === 'mailGet'"));
  assert.match(b,/Object\.hasOwn\(mine, id\)/);assert.match(b,/Object\.hasOwn\(d\.friends, by\)/);assert.match(b,/l\.push\(\{ by: id, s: [^}]*, e: q\.endAt \}\)/);
});
test('自选画板最大 96×80，和电脑版同一种格式',()=>{assert.match(mob,/a>96\|\|!Number\.isInteger\(c\)\|\|c<1\|\|c>80/);assert.match(mob,/'@'\+crW\+'x'\+crH\+crCus\.mode/)});
test('像素格边缘取整，细格子不漏缝',()=>{
  const core=mob.slice(mob.indexOf('/*CRABFIT*/'),mob.indexOf('/*/CRABFIT*/')),rects=[],g={setTransform(){},clearRect(){},fillRect:(...a)=>rects.push(a)},c=vm.createContext({CS:8,Path2D:class{},devicePixelRatio:3});
  vm.runInContext(core+';this.d=drawPix',c);const s=.25,p=[];for(let x=0;x<96;x++)p.push([-5+x*s,0,'#000',s,s]);c.d({clientWidth:136,width:0,height:0,getContext:()=>g},p);
  for(let i=1;i<rects.length;i++)assert.equal(rects[i][0],rects[i-1][0]+rects[i-1][2]);
});
test('自己不会出现在自己的好友和一起专注里', () => { const m = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'mobile.html'), 'utf8'), v = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'server.js'), 'utf8'); assert.match(m, /x\[0\]!==ME\?\.u/); assert.match(m, /delete d\.friends\[ME\.u\]/); assert.match(v, /id === by \|\| !Object\.hasOwn\(mine, id\)/); });
