// 发布新安装包的「自己更新」信息：node release-app.js <服务器仓库目录> <xiaoqian-win.zip> <appv> <下载地址>
// appv 要和这个安装包 main.js 里的 APPV 一样（比如 v1.3.2 → 132）；下载地址用 GitHub Release 的固定地址
//   https://github.com/shuranyang33-arch/Repository-name-clawd-server/releases/download/v1.3.2/xiaoqian-win.zip
// 先把压缩包传到 GitHub Release（release-github.ps1），再跑这个；然后在仓库里提交推送 lite/app.json，Render 部署后，
// 装着新外壳（v1.3.1 起）的人会在后台下载、核对签名和 sha256，问一句「重启更新吗」，或下次打开时自动换上。
// 私钥和页面更新用同一把：~/.clawd/update-key.pem
// Mac 包：加 --mac，写到 lite/app-mac.json（Mac 版只提示「去下载页」，不自己换外壳）
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const MACF = process.argv.includes('--mac');
const [repo, zip, appvS, url] = process.argv.slice(2).filter(a => a !== '--mac');
if (!repo || !zip || !appvS || !url) throw new Error('用法：node release-app.js <仓库目录> <zip> <appv> <下载地址>');
const appv = Number(appvS); if (!Number.isInteger(appv)) throw new Error('appv 要是整数');
const m = fs.readFileSync(path.join(__dirname, 'main.js'), 'utf8').match(/const APPV = (\d+);/);
if (!m || Number(m[1]) !== appv) throw new Error('main.js 里的 APPV 是 ' + (m && m[1]) + '，和 ' + appv + ' 不一样');
// CLAWD_UPDATE_KEY 可以是私钥文件全文（GitHub Actions 的 Secret），也可以是私钥文件路径；都没设就用 ~/.clawd/update-key.pem（本地流程）
const keyEnv = process.env.CLAWD_UPDATE_KEY;
const keyPem = keyEnv && keyEnv.includes('-----BEGIN') ? keyEnv.replace(/\\n/g, '\n') : fs.readFileSync(keyEnv || path.join(os.homedir(), '.clawd', 'update-key.pem'));
const key = crypto.createPrivateKey(keyPem);
const buf = fs.readFileSync(zip);
const body = { appv, url, sha256: crypto.createHash('sha256').update(buf).digest('hex'), size: buf.length };
const sig = crypto.sign(null, Buffer.from(JSON.stringify(body)), key).toString('base64');
// 国内镜像（可选）：MIRROR_BASE 是 Gitee 发行版附件目录，如
// https://gitee.com/XIAOQIANhome/xiaoqian-download/releases/download/v1.3.19
// Gitee 单附件上限 100MB，更新包按 90MB 分卷（xiaoqian-win.zip.part00…），程序自己下载拼合校验，用户不用手动合并。
// 老字段 url/sig 不动（老版本只认它们）；mirrors 用第二道签名 sig2 覆盖。
let extra = {};
const dlUrl = String(process.env.DL_URL || '').trim(); // dl.xiaoqian.app 整包镜像（单 part=整包），签名进 sig2
const mirrorsAll = [];
if (/^https:\/\//.test(dlUrl)) mirrorsAll.push({ name: 'dl', parts: [{ url: dlUrl, size: buf.length, sha256: body.sha256 }] });
const mirrorBase = String(process.env.MIRROR_BASE || '').replace(/\/+$/, '');
if (mirrorBase) {
  const PART = 90 * 1024 * 1024, parts = [], zipName = path.basename(zip);
  for (let off = 0, i = 0; off < buf.length; off += PART, i++) {
    const chunk = buf.subarray(off, Math.min(buf.length, off + PART));
    parts.push({ url: mirrorBase + '/' + zipName + '.part' + String(i).padStart(2, '0'),
      size: chunk.length, sha256: crypto.createHash('sha256').update(chunk).digest('hex') });
  }
  mirrorsAll.push({ name: 'gitee', parts });
}
if (mirrorsAll.length) extra = { mirrors: mirrorsAll, sig2: crypto.sign(null, Buffer.from(JSON.stringify({ ...body, mirrors: mirrorsAll })), key).toString('base64') };
const out = path.join(repo, 'lite'); fs.mkdirSync(out, { recursive: true });
const name = MACF ? 'app-mac.json' : 'app.json';
fs.writeFileSync(path.join(out, name), JSON.stringify({ ...body, ...extra, sig }));
console.log('已签名安装包', appv, body.size, '字节 →', path.join(out, name));
