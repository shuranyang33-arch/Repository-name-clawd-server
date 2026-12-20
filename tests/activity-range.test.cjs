const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const desk=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8');

function loadRange(mode,box){
  const m=desk.match(/let RANGE=[\s\S]*?function rangeMenu\(\)\{[\s\S]*?\]\}/);
  assert.ok(m,'range block');
  const store={get:(k,d)=>({mode,box}),set:()=>{}};
  const ctx=vm.createContext({store,PW:76,P:{x:0,y:0},desktop:{window:{}},document:{getElementById:()=>null,createElement:()=>({style:{},querySelector:()=>({})}),body:{appendChild:()=>{}}},
    WA:()=>({x:0,y:0,w:1280,h:800}),hatPx:()=>20,L3:(a)=>a,stopWalk:()=>{},fit:()=>{},savePos:()=>{},say:()=>{},setTimeout:()=>0,clearTimeout:()=>{},window:{addEventListener:()=>{},removeEventListener:()=>{}}});
  vm.runInContext(m[0]+'\n;globalThis.api={rangeBounds,rangeClampP,get P(){return P},set P(v){P=v},RANGE}',ctx);
  return ctx.api;
}

test('full mode bounds stay inside work area, avoid taskbar edge',()=>{
  const a=loadRange('full',null);const b=a.rangeBounds();
  assert.ok(b.x0>=0&&b.y0>=28&&b.x1<=1280-76&&b.y1<=800-52-14);
});
test('box mode bounds = drawn box, clamp never leaves box',()=>{
  const a=loadRange('box',{x:.5,y:.25,w:.3,h:.4});const b=a.rangeBounds();
  assert.equal(Math.round(b.x0),640);assert.equal(Math.round(b.y0),200);
  a.P={x:0,y:0};a.rangeClampP();assert.ok(a.P.x>=b.x0&&a.P.y>=b.y0);
  a.P={x:9999,y:9999};a.rangeClampP();assert.ok(a.P.x<=b.x1&&a.P.y<=b.y1);
});
test('edge mode is default and unchanged walk path exists',()=>{
  assert.match(desk,/return\{mode:'edge',box:null\}/);
  assert.match(desk,/if\(RANGE\.mode!=='edge'\)\{rangeClampP\(\)/);
  assert.match(desk,/yGap-=walkDir\*v\*ySide/); // 原桌面边走位保留
});
test('draw overlay is bounded: 60s timeout, Esc, blur cancel; box border click-through',()=>{
  assert.match(desk,/rangeDrawTimer=setTimeout\(rangeDrawCancel,60000\)/);
  assert.match(desk,/e\.key==='Escape'/);
  assert.match(desk,/window\.addEventListener\('blur',rangeDrawCancel\)/);
  assert.match(desk,/#rangeBox\{[^}]*pointer-events:none/);
  // hitAt only captures #rangeDraw which exists solely while drawing
  assert.match(desk,/#ground,\.pgrip,#rangeDraw/);
  assert.doesNotMatch(desk,/closest\([^)]*#rangeBox/);
});
test('settings menu: three modes + draw + clear, remembered in clawd-range',()=>{
  assert.match(desk,/活动范围/);assert.match(desk,/桌面边散步（默认）/);
  assert.match(desk,/全屏到处跑/);assert.match(desk,/画一个框/);assert.match(desk,/清除框，回到桌面边/);
  assert.match(desk,/store\.set\('clawd-range',RANGE\)/);
});
test('game/media foreground dodges to bottom corners',()=>{
  assert.match(desk,/screenLast==='game'\|\|screenLast==='media'/);
  assert.match(desk,/ty=dodge\?b\.y1:/);
});
