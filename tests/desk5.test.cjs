const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');
const page=fs.readFileSync(path.join(__dirname,'..','clawd2','index.html'),'utf8');
const main=fs.readFileSync(path.join(__dirname,'..','app','main.js'),'utf8');
const shim=fs.readFileSync(path.join(__dirname,'..','app','shim.js'),'utf8');
const pcode=page.slice(page.indexOf('/*DESK5-START*/'),page.indexOf('/*DESK5-END*/'));
const {feedComment,battState,unionWA}=new Function(pcode+';return {feedComment,battState,unionWA}')();
const mcode=main.slice(main.indexOf('/*DESK5-MAIN-START*/'),main.indexOf('/*DESK5-MAIN-END*/'));
const {unionRect,feedCheck}=new Function('path',mcode+';return {unionRect,feedCheck}')(path);

test('feed comment by extension, trilingual',()=>{
  assert.match(feedComment('a.PDF')[0],/PDF 有点硬/);
  assert.match(feedComment('x.png')[1],/picture/);
  assert.match(feedComment('x.zip')[2],/Verpackt/);
  assert.equal(feedComment('noext').length,3);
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
test('shell: trash only, native confirm default cancel, shortcut, displays',()=>{
  assert.match(main,/h\('feedTrash'/);
  assert.match(main,/shell\.trashItem\(p\)/);
  assert.doesNotMatch(main,/feedTrash[\s\S]{0,2000}unlink|feedTrash[\s\S]{0,2000}rmSync/);
  assert.match(main,/defaultId: 1, cancelId: 1/);
  assert.match(main,/globalShortcut\.register\('CommandOrControl\+Shift\+H', toggleHide\)/);
  assert.doesNotMatch(main,/idleSec|powerMonitor/);
  assert.match(main,/screen\.getAllDisplays\(\)/);
  assert.match(main,/display-added/);assert.match(main,/display-removed/);
  assert.match(main,/const unionWork/);
  assert.match(shim,/invoke\('displays'\)/);
});
test('page wiring: drop feeds, status slots, menu toggles, graceful old shell',()=>{
  assert.match(page,/feedFiles\(paths\)/);
  assert.match(page,/window\.lite\.pathFor/);
  assert.match(page,/电量低，犯困/);assert.match(page,/电脑卡，冒汗中/);
  assert.doesNotMatch(page,/陪干活|陪你干活|clawd-work|idleSec|WORKING/);assert.match(page,/Ctrl\+Shift\+H/);
  assert.match(page,/navigator\.getBattery/);
  assert.match(page,/d\?\.shown/);assert.match(page,/d\?\.displays/);
  assert.match(page,/喂文件要新版外壳/);
});

test('discoverability: drag near opens mouth, hide warns first, tray, shortcut taken',()=>{
  // 喂文件平时不显示：拖近才张嘴说给我吃的吗，远处收嘴
  assert.match(page,/function dragNear\(e\)/);
  assert.match(page,/给我吃的吗？/);
  assert.doesNotMatch(page,/id="qbFeed"|id="qbHide"/);
  // 藏起来先说怎么找回来，2 秒后再消失；只藏不切换（连点/快捷键插队不会弹回来）
  assert.match(page,/要找我就按 Ctrl\+Shift\+H，或者双击桌面图标/);
  assert.match(page,/hideTimer=setTimeout\([\s\S]{0,220}invoke\('hideWin','hide'\)[\s\S]{0,120}\},2000\)/);
  assert.match(main,/mode === 'hide'\) hideWinOnly\(\)/);
  // 快捷键被占用要告诉用户（启动时一天一次 + 藏之前），并给托盘/桌面图标退路
  assert.match(page,/Ctrl\+Shift\+H 被别的软件占了/);
  assert.match(page,/clawd-hidekey-warned/);
  assert.match(page,/右下角小钳图标/);
  assert.match(main,/h\('hideKey', \(\) => \(\{ key: hideKeyOK, tray: !!tray \}\)\)/);
  // 系统托盘：藏起来时也在，点一下出来，右键能退出；双击桌面图标也能回来
  assert.match(main,/new Tray\(img\)/);
  assert.match(main,/tray\.on\('click', showWin\)/);
  assert.match(main,/tray\.setContextMenu/);
  assert.match(main,/退出小钳/);assert.match(main,/\{ label: t\[2\], click: \(\) => app\.quit\(\) \}/);
  assert.match(main,/create\(\); createTray\(\);/);
  assert.match(main,/app\.on\('second-instance', \(\) => showWin\(\)\)/);
  // 藏起来后角色还在点不了：每 1.5 秒 reTop 和 blur 的 reTop 不能把 hide() 藏好的窗口顶出来
  // （Windows 上 setAlwaysOnTop/moveTop 会重新显示隐藏窗口，穿透还开着就看得见点不了）
  assert.match(main,/function reTop\(\) \{[\s\S]{0,300}hiddenByKey \|\| !win\.isVisible\(\)[\s\S]{0,200}setAlwaysOnTop/);
  assert.match(main,/h\('setTop',[\s\S]{0,200}hiddenByKey \|\| !w\.isVisible\(\)\) return/);
  // hiddenByKey 声明必须在 reTop 之前，别靠调用时机躲 TDZ
  assert.ok(main.indexOf('let hiddenByKey') < main.indexOf('function reTop()'));
});
