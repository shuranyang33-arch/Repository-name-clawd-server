const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const page=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const main=fs.readFileSync(path.join(__dirname,'..','app','main.js'),'utf8');
const shim=fs.readFileSync(path.join(__dirname,'..','app','shim.js'),'utf8');
const pcode=page.slice(page.indexOf('/*DESK5-START*/'),page.indexOf('/*DESK5-END*/'));
const {feedComment,workState,battState,unionWA}=new Function(pcode+';return {feedComment,workState,battState,unionWA}')();
const mcode=main.slice(main.indexOf('/*DESK5-MAIN-START*/'),main.indexOf('/*DESK5-MAIN-END*/'));
const {unionRect,feedCheck}=new Function('path',mcode+';return {unionRect,feedCheck}')(path);

test('feed comment by extension, trilingual',()=>{
  assert.match(feedComment('a.PDF')[0],/PDF 有点硬/);
  assert.match(feedComment('x.png')[1],/picture/);
  assert.match(feedComment('x.zip')[2],/Verpackt/);
  assert.equal(feedComment('noext').length,3);
});
test('work state only from idle seconds',()=>{
  assert.equal(workState(0),'working');assert.equal(workState(119),'working');
  assert.equal(workState(300),'idle');assert.equal(workState(600),'away');assert.equal(workState(-1),'unknown');
});
test('battery state',()=>{
  assert.equal(battState(0.15,false),'low');assert.equal(battState(0.15,true),'ok');
  assert.equal(battState(1,true),'full');assert.equal(battState(0.8,false),'ok');assert.equal(battState(NaN,false),'unknown');
});
test('multi-display union',()=>{
  assert.deepEqual(unionWA([{x:0,y:0,width:1920,height:1040},{x:1920,y:-200,width:1280,height:1000}]),
    {x:0,y:-200,w:3200,h:1240});
  assert.equal(unionWA([]),null);
  assert.deepEqual(unionRect([{x:-1280,y:0,width:1280,height:800},{x:0,y:0,width:1920,height:1040}]),
    {x:-1280,y:0,width:3200,height:1040});
});
test('feedCheck refuses folders, roots and itself',()=>{
  assert.equal(feedCheck('/home/u/a.pdf',{isFile:true},'/opt/xiaoqian'),'');
  assert.equal(feedCheck('/home/u/dir',{isFile:false},'/opt/xiaoqian'),'notfile');
  assert.equal(feedCheck('/home/u/gone',null,'/opt/xiaoqian'),'notfile');
  assert.equal(feedCheck('/opt/xiaoqian/Xiaoqian.exe',{isFile:true},'/opt/xiaoqian'),'self');
  assert.equal(feedCheck('',{isFile:true},''),'bad');
});
test('shell: trash only, native confirm default cancel, shortcut, idle, displays',()=>{
  assert.match(main,/h\('feedTrash'/);
  assert.match(main,/shell\.trashItem\(p\)/);
  assert.doesNotMatch(main,/feedTrash[\s\S]{0,2000}unlink|feedTrash[\s\S]{0,2000}rmSync/);
  assert.match(main,/defaultId: 1, cancelId: 1/);
  assert.match(main,/globalShortcut\.register\('CommandOrControl\+Shift\+H', toggleHide\)/);
  assert.match(main,/powerMonitor\.getSystemIdleTime\(\)/);
  assert.match(main,/screen\.getAllDisplays\(\)/);
  assert.match(main,/display-added/);assert.match(main,/display-removed/);
  assert.match(main,/const unionWork/);
  assert.match(shim,/invoke\('displays'\)/);
});
test('page wiring: drop feeds, status slots, menu toggles, graceful old shell',()=>{
  assert.match(page,/feedFiles\(paths\)/);
  assert.match(page,/window\.lite\.pathFor/);
  assert.match(page,/陪你干活中/);assert.match(page,/电量低，犯困/);assert.match(page,/电脑卡，冒汗中/);
  assert.match(page,/clawd-work-on/);assert.match(page,/Ctrl\+Shift\+H/);
  assert.match(page,/navigator\.getBattery/);
  assert.match(page,/d\?\.shown/);assert.match(page,/d\?\.displays/);
  assert.match(page,/喂文件要新版外壳/);
});
