const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const desk=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8');

// 复刻修复后的墙角走位公式采样：挤在左右墙角 600 帧，位置不振荡、方向不乱翻
function simEdge(startX,dir,friends){
  const a={x:0,w:1280},PW=76;let x=startX,walkDir=dir,turnAt=-1e9,yGap=8,ySide=1;const xs=[];let flips=0;
  for(let f=0;f<600;f++){const now=f*16.7,v=2.4*.28;x+=walkDir*v;
    const turn=nd=>{if(walkDir!==nd&&now-turnAt>400){walkDir=nd;turnAt=now;flips++;return true}return false};
    if(friends){yGap-=walkDir*v*ySide;if(yGap<6){yGap=6;turn(-walkDir)}
      const MAXG=Math.round(PW*1.5);if(yGap>MAXG)yGap=MAXG}
    if(x<=a.x+6){x=a.x+6;turn(1)}else if(x>=a.x+a.w-PW-6){x=a.x+a.w-PW-6;turn(-1)}
    xs.push(x)}
  return{xs,flips};
}
test('left corner: settles and walks away, no oscillation',()=>{
  const{xs,flips}=simEdge(4,-1,false);
  assert.ok(flips<=2,'flips '+flips);
  assert.ok(xs[xs.length-1]>200,'walked away '+xs[xs.length-1]);
  const tail=xs.slice(-100);assert.ok(tail.every((v,i)=>i===0||v>=tail[i-1]-.001),'monotonic tail');
});
test('right corner with friends: no left-right shaking',()=>{
  const{xs,flips}=simEdge(1280-76-4,1,true);
  assert.ok(flips<=4,'flips '+flips);
  // 相邻帧位移方向变化次数少（不是每帧反向）
  let rev=0;for(let i=2;i<xs.length;i++){const d1=xs[i-1]-xs[i-2],d2=xs[i]-xs[i-1];if(d1*d2<0)rev++}
  assert.ok(rev<=4,'reversals '+rev);
});
test('full/box target clamped into bounds each frame (corner arrival)',()=>{
  assert.match(desk,/tx=Math\.min\(Math\.max\(tx,bb\.x0\),bb\.x1\)/);
  assert.match(desk,/if\(dist<=Math\.max\(4,v\)\)\{P\.x=tx;P\.y=ty;stopWalk\(\)/);
});
test('edge bounce is direction-aware with cooldown and clamp',()=>{
  assert.match(desk,/walkTurnAt=0/);
  assert.match(desk,/Date\.now\(\)-walkTurnAt>400/);
  assert.match(desk,/if\(P\.x<=a\.x\+6\)\{P\.x=a\.x\+6;turn\(1\)\}/);
  assert.doesNotMatch(desk,/if\(P\.x<=a\.x\+6\|\|P\.x>=a\.x\+a\.w-PW-6\)walkDir\*=-1/);
});
test('yard side switch only when other side fits, with hysteresis',()=>{
  assert.match(desk,/x\+w>a\.x\+a\.w\+8&&P\.x\+PW\+10\+pe-w>=a\.x/);
  assert.match(desk,/x<a\.x-8&&P\.x-10-pe\+w<=a\.x\+a\.w/);
});
