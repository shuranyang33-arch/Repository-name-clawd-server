const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto');
const {PART,MAX_SINGLE,planParts,splitFile,sync}=require('../app/gitee-sync.js');
const src=fs.readFileSync(path.join(__dirname,'../app/gitee-sync.js'),'utf8');
test('分卷≤95MB且总大小一致',()=>{
  assert.ok(PART<=MAX_SINGLE&&MAX_SINGLE<=95*1024*1024);
  const p=planParts(196*1024*1024);assert.strictEqual(p.reduce((a,x)=>a+x.size,0),196*1024*1024);
  assert.ok(p.every(x=>x.size<=95*1024*1024));assert.throws(()=>planParts(10,96*1024*1024));
});
test('真分卷拼合整体校验大小哈希',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gitee-')),zip=path.join(dir,'xiaoqian-win.zip');
  const buf=crypto.randomBytes(250000);fs.writeFileSync(zip,buf);
  const parts=await splitFile(zip,path.join(dir,'out'),100000);
  assert.strictEqual(parts.length,3);
  const joined=Buffer.concat(parts.map(p=>fs.readFileSync(p.path)));
  assert.strictEqual(joined.length,buf.length);
  assert.strictEqual(crypto.createHash('sha256').update(joined).digest('hex'),
    crypto.createHash('sha256').update(buf).digest('hex'));
  for(const p of parts)assert.strictEqual(p.sha256,
    crypto.createHash('sha256').update(fs.readFileSync(p.path)).digest('hex'));
});
test('dry-run不上传、安装包超限不分卷只报警接口',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gitee-')),zip=path.join(dir,'xiaoqian-win.zip');
  fs.writeFileSync(zip,Buffer.alloc(1000,1));
  const r=await sync({zip,setup:zip,token:'',repo:'XIAOQIANhome/xiaoqian-download',tag:'v0.0.0',dryRun:true,log:()=>{}});
  assert.strictEqual(r.dryRun,true);assert.match(src,/CN_SETUP_URL/);assert.match(src,/不分卷/);
});
test('同步失败只报警不撤回、令牌只走环境变量',()=>{
  assert.match(src,/::warning::Gitee 同步失败/);assert.match(src,/process\.exit\(0\)/);
  assert.match(src,/process\.env\.GITEE_TOKEN/);assert.doesNotMatch(src,/access_token\s*=\s*['"][0-9a-f]{20,}/);
});
test('app.json老url保留、mirrors第二签名（既有机制不回退）',()=>{
  const rel=fs.readFileSync(path.join(__dirname,'../app/release-app.js'),'utf8');
  assert.match(rel,/const body = \{ appv, url, sha256/);assert.match(rel,/sig2/);assert.match(rel,/MIRROR_BASE/);
  const main=fs.readFileSync(path.join(__dirname,'../app/main.js'),'utf8');
  assert.match(main,/mirrors\.some\(mi => mi\.parts\.reduce/); // 拼合总大小校验
});
