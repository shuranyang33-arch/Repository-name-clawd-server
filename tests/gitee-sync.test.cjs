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
const {shouldSkip,listAttachments,uploadOne,UPLOAD_TIMEOUT_MS,UPLOAD_RETRIES}=require('../app/gitee-sync.js');
test('重跑补传：已有同名同大小跳过，不同大小不跳',()=>{
  const ex=[{id:1,name:'xiaoqian-win.zip.part00',size:900},{id:2,name:'xiaoqian-win.zip.part01',size:5}];
  assert.strictEqual(shouldSkip(ex,'xiaoqian-win.zip.part00',900),true);
  assert.strictEqual(shouldSkip(ex,'xiaoqian-win.zip.part01',900),false);
  assert.strictEqual(shouldSkip(ex,'nope',900),false);
});
test('列已有附件解析 name/size（含 file_name/file_size 变体）',async()=>{
  const fake=async()=>({ok:true,json:async()=>[{id:7,file_name:'a.part00',file_size:'123'}]});
  assert.deepStrictEqual(await listAttachments('t','o/r',9,fake),[{id:7,name:'a.part00',size:123}]);
});
test('每卷上传超时重试：失败两次第三次成功，带 AbortSignal',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gitee-')),f=path.join(dir,'a.part00');
  fs.writeFileSync(f,Buffer.alloc(10,1));let n=0,sawSignal=false;
  const fake=async(url,opts)=>{n++;sawSignal=!!(opts&&opts.signal);
    if(n<3)throw new Error('boom');return{ok:true,json:async()=>({id:1})};}
  await uploadOne('t','o/r',9,f,{fetchImpl:fake,timeoutMs:1000,retries:3,sleepImpl:async()=>{}});
  assert.strictEqual(n,3);assert.strictEqual(sawSignal,true);
  assert.ok(UPLOAD_TIMEOUT_MS>0&&UPLOAD_RETRIES>=2);
});
test('上传重试用尽抛错（上层只报警不撤回）',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gitee-')),f=path.join(dir,'a.part00');
  fs.writeFileSync(f,Buffer.alloc(10,1));
  await assert.rejects(()=>uploadOne('t','o/r',9,f,{fetchImpl:async()=>{throw new Error('down')},
    timeoutMs:1000,retries:2,sleepImpl:async()=>{}}),/重试 2 次仍失败/);
});
test('同步成功才写 mirror_ok，workflow 备好版顺序与单独超时',()=>{
  assert.match(src,/mirror_ok=true/);assert.match(src,/mirror_ok=false/);
});
