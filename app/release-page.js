// 发布安装包版的新页面（自动更新用）：node release-page.js <服务器仓库目录>
// 先跑 build-page.js 生成 page/，再运行这个：签名后把文件放进 <仓库>/lite/，提交推送后 Render 部署，大家的安装包就会收到更新。
// 私钥在 ~/.clawd/update-key.pem（不在仓库里，丢了就重新生成一对，把新公钥写进 main.js，再发一次新安装包）。
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const repo = process.argv[2]; if (!repo) throw new Error('用法：node release-page.js <服务器仓库目录>');
// CLAWD_UPDATE_KEY 可以是私钥文件全文（GitHub Actions 的 Secret），也可以是私钥文件路径；都没设就用 ~/.clawd/update-key.pem（本地一键流程）
const keyEnv = process.env.CLAWD_UPDATE_KEY;
const keyPem = keyEnv && keyEnv.includes('-----BEGIN') ? keyEnv.replace(/\\n/g, '\n') : fs.readFileSync(keyEnv || path.join(os.homedir(), '.clawd', 'update-key.pem'));
const key = crypto.createPrivateKey(keyPem);
const page = path.join(__dirname, 'page');
const ver = JSON.parse(fs.readFileSync(path.join(page, 'version.json'), 'utf8'));
const files = {};
for (const f of ['index.html', 'shim.js']) files[f] = crypto.createHash('sha256').update(fs.readFileSync(path.join(page, f))).digest('hex');
const body = { v: ver.v, minShell: ver.minShell, files };
const sig = crypto.sign(null, Buffer.from(JSON.stringify(body)), key).toString('base64');
const out = path.join(repo, 'lite'); fs.mkdirSync(out, { recursive: true });
for (const f of Object.keys(files)) fs.copyFileSync(path.join(page, f), path.join(out, f));
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ ...body, sig }));
console.log('已签名，版本', ver.v, '→', out);
