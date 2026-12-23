const test=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');const os=require('node:os');
const root=path.join(__dirname,'..');
const main=fs.readFileSync(path.join(root,'app/main.js'),'utf8');
const dl=fs.readFileSync(path.join(root,'download.html'),'utf8');
const rel=fs.readFileSync(path.join(root,'app/release-app.js'),'utf8');
// 抽 main.js 里的纯函数真跑（verifyApp 需要 PUB，换成测试钥匙）
function extract(name){let i=main.indexOf('function '+name);if(main.slice(i-6,i)==='async ')i-=6;assert.ok(i>=0,name);let d=0;for(let j=main.indexOf('{',i);j<main.length;j++){if(main[j]==='{')d++;if(main[j]==='}'&&--d===0)return main.slice(i,j+1)}throw new Error(name)}
const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519');
const sandbox={crypto,fs,path,PUB:publicKey,tellProg:()=>{}};
const code=['appBody','appMirrorsOK','verifyApp','appDownloadPlan','streamToFile','downloadAppZip'].map(extract).join('\n');
const fn=new Function(...Object.keys(sandbox),code+';return {verifyApp,appDownloadPlan,downloadAppZip}');
const {verifyApp,appDownloadPlan,downloadAppZip}=fn(...Object.values(sandbox));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function signed(parts){const zip=Buffer.concat(parts);const body={appv:149,url:'https://github.example/x.zip',sha256:sha(zip),size:zip.length};
  const mirrors=[{name:'gitee',parts:parts.map((p,i)=>({url:'https://gitee.example/x.zip.part0'+i,size:p.length,sha256:sha(p)}))}];
  return {...body,mirrors,sig:crypto.sign(null,Buffer.from(JSON.stringify(body)),privateKey).toString('base64'),
    sig2:crypto.sign(null,Buffer.from(JSON.stringify({...body,mirrors})),privateKey).toString('base64')}}
test('mirrors 进 sig2，老字段老签名不变；篡改分卷验不过',()=>{
  const m=signed([Buffer.alloc(10,1),Buffer.alloc(5,2)]);
  assert.equal(verifyApp(m),true);
  const old={appv:m.appv,url:m.url,sha256:m.sha256,size:m.size,sig:m.sig};
  assert.equal(verifyApp(old),true,'老格式照常');
  const bad=JSON.parse(JSON.stringify(m));bad.mirrors[0].parts[0].url='https://evil.example/x';
  assert.equal(verifyApp(bad),false);
  const nosig2={...m};delete nosig2.sig2;assert.equal(verifyApp(nosig2),false,'有 mirrors 必须有 sig2');
});
test('下载计划先 dl 直链再镜像分卷后 GitHub',()=>{
  const m=signed([Buffer.alloc(3)]);const plan=appDownloadPlan(m);
  assert.equal(plan[0].url,'https://dl.xiaoqian.app/xiaoqian-win.zip');assert.equal(plan[1].kind,'parts');assert.equal(plan[2].kind,'url');assert.equal(plan[2].url,m.url);
});
test('分卷拼合流式写盘整体校验，坏卷回退 GitHub',async()=>{
  const parts=[Buffer.alloc(1000,7),Buffer.alloc(500,8)];const m=signed(parts);
  const origFetch=global.fetch;
  const serve=map=>async u=>{const b=map[u];if(!b)return{ok:false,status:404};
    return{ok:true,body:new ReadableStream({start(c){c.enqueue(b);c.close()}})}};
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xq-mirror-'));const zip=path.join(dir,'app.zip');
  try{
    global.fetch=serve({[m.mirrors[0].parts[0].url]:parts[0],[m.mirrors[0].parts[1].url]:parts[1]});
    assert.equal(await downloadAppZip(m,zip),true);
    assert.deepEqual(fs.readFileSync(zip),Buffer.concat(parts));
    global.fetch=serve({[m.mirrors[0].parts[0].url]:Buffer.alloc(1000,9),[m.mirrors[0].parts[1].url]:parts[1],[m.url]:Buffer.concat(parts)});
    assert.equal(await downloadAppZip(m,zip),true,'坏卷应回退 GitHub');
    assert.deepEqual(fs.readFileSync(zip),Buffer.concat(parts));
    global.fetch=serve({});
    assert.equal(await downloadAppZip(m,zip),false);
  }finally{global.fetch=origFetch;fs.rmSync(dir,{recursive:true,force:true})}
});
test('不攒内存：没有 Buffer.concat(chunks) 整包下载',()=>{
  assert.doesNotMatch(main,/Buffer\.concat\(chunks\)/);assert.match(main,/createWriteStream/);
});
test('商店版关自带外壳更新，页面更新不受影响',()=>{
  assert.match(main,/const STORE = !!process\.windowsStore/);
  assert.match(main,/if \(STORE\) return \{ st: 'store' \}/);
  assert.match(main,/MAC \|\| STEAM \|\| STORE/);
});
test('下载页主按钮指 dl v1.3.22 直链，备用指 GitHub v1.3.22，Mac/Linux 标 v1.3.22、免安装标 v1.3.22，无 v1.3.5 旧链接',()=>{
  assert.doesNotMatch(dl,/v1\.3\.5/);
  assert.match(dl,/<a class="dl" id="dl"[^>]*href="https:\/\/dl\.xiaoqian\.app\/xiaoqian-setup-1\.3\.22\.exe">/); // dl 1.3.22 包已传齐，主按钮指直链
  assert.match(dl,/备用下载 v1\.3\.22（GitHub）/);assert.match(dl,/Backup download v1\.3\.22 \(GitHub\)/);assert.match(dl,/Backup-Download v1\.3\.22 \(GitHub\)/);assert.match(dl,/id="cn"[^>]*href="https:\/\/github\.com\/shuranyang33-arch\/Repository-name-clawd-server\/releases\/download\/v1\.3\.22\/xiaoqian-setup\.exe"/);assert.match(dl,/Windows \/ Mac \/ Linux v1\.3\.22/);assert.match(dl,/id=\"dllinux\"[^>]*href=\"https:\/\/dl\.xiaoqian\.app\/xiaoqian-linux-1\.3\.22\.AppImage\"/);assert.doesNotMatch(dl,/1\.3\.19/);assert.doesNotMatch(dl,/1\.3\.20/);assert.doesNotMatch(dl,/1\.3\.21/);assert.match(dl,/免安装版 v1\.3\.22/);assert.doesNotMatch(dl,/xiaoqian-setup-1\.3\.19\.exe/);
  assert.match(dl,/已切换到国内高速线路/);
});
test('release-app 支持 MIRROR_BASE 分卷+sig2，老字段不动',()=>{
  assert.match(rel,/MIRROR_BASE/);assert.match(rel,/90 \* 1024 \* 1024/);assert.match(rel,/sig2/);
  assert.match(rel,/const body = \{ appv, url, sha256:/);
});
