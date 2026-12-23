const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const desk=fs.readFileSync(path.join(__dirname,'..','clawd2/index.html'),'utf8');

test('photo v2: 4x hi-res, thumb for cloud, beach-grade background',()=>{
  assert.match(desk,/cv\.width=640\*S;cv\.height=420\*S/);
  assert.match(desk,/imageSmoothingEnabled=false/);
  assert.match(desk,/return \{hi:URL\.createObjectURL\(hiB\),thumb:/);
  assert.match(desk,/img:ph\.thumb/); // 云存档只存缩略图
  assert.match(desk,/brPhotoShow\(ph\.hi,m\)/); // 弹窗/保存高清
  assert.match(desk,/海面碎光/);assert.match(desk,/湿沙光泽带/);assert.match(desk,/双层柔和浪花/);
  assert.doesNotMatch(desk,/for\(let i=0;i<7;i\+\+\)x\.fillRect\(20\+i\*92/); // 旧白色横线浪花没了
});

test('stale review copy gone from call sites (no-review listing)',()=>{
  assert.doesNotMatch(desk,/T\('📮 审核中'\)/);
  assert.doesNotMatch(desk,/审核通过后上架商店，卖出的贝壳归你'\);up\.onclick/);
  assert.match(desk,/直接上架到商店/);assert.doesNotMatch(desk,/📮 投稿|已投稿|审核中/);
});

test('plain web: no claude channel, no uncaught error',()=>{
  assert.match(desk,/typeof claude==='undefined'\)return/);
});
