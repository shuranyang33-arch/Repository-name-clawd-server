const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const root=path.join(__dirname,'..');
const main=fs.readFileSync(path.join(root,'app/main.js'),'utf8');
const preload=fs.readFileSync(path.join(root,'app/preload.js'),'utf8');
const desk=fs.readFileSync(path.join(root,'clawd2/index.html'),'utf8');
const mob=fs.readFileSync(path.join(root,'mobile.html'),'utf8');

test('sandbox 开着，preload 只用 electron 子集',()=>{
  assert.match(main,/sandbox: true/);assert.doesNotMatch(main,/sandbox: false/);
  assert.match(preload,/require\('electron'\)/);assert.doesNotMatch(preload,/require\('(fs|path|os|child_process)'\)/);
});
test('readdir/stat/trash 只许自己的目录，删除要确认',()=>{
  assert.match(main,/function fsAllowed\(p, forTrash\)/);
  assert.match(main,/h\('readdir', async p => \(await fs\.promises\.readdir\(fsAllowed\(p\)/);
  assert.match(main,/h\('stat', async p => \{ const s = await fs\.promises\.stat\(fsAllowed\(p\)\)/);
  assert.match(main,/const target = fsAllowed\(p, true\)/);
  assert.match(main,/移到回收站[\s\S]{0,600}dialog\.showMessageBox/);
  assert.doesNotMatch(main,/trashItem\(expand\(p\)\)/);
});
test('桌面和手机页都有 CSP，挡外部脚本和 object',()=>{
  for(const s of [desk,mob]){assert.match(s,/Content-Security-Policy/);assert.match(s,/object-src 'none'/);assert.match(s,/base-uri 'none'/)}
});
test('调色板颜色必须是十六进制，坏数据进不了 SVG fill',()=>{
  for(const s of [desk,mob])assert.match(s,/if\(\/\^\[0-9a-f\]\{6\}\$\/i\.test\(hx\)\)m\[CUS\[i\]\]='#'\+hx/);
});
test('版本号统一来源（package/installer/APPV，preload 不再手写）',()=>{
  const v=JSON.parse(fs.readFileSync(path.join(root,'app/package.json'),'utf8')).version;
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,'app/installer/package.json'),'utf8')).version,v);
  assert.doesNotMatch(preload,/version: '\d+\.\d+\.\d+'/,'preload 不许再手写版本号');
  assert.match(preload,/--xiaoqian-version=/);assert.match(main,/additionalArguments: \['--xiaoqian-version=' \+ app\.getVersion\(\)\]/);
  const appv=Number(main.match(/const APPV = (\d+)/)[1]);
  const [a,b,c]=v.split('.').map(Number);
  assert.equal(appv,a*100+b*10+c,'APPV 应为 x.y.z 对应的 xyz');
});
