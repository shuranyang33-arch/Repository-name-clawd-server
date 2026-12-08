// Mac 包用：直接拿仓库里正在发布的 lite/index.html + lite/shim.js 当安装包自带页面（和 Render 上发的一模一样）
// 用法：node build-page-lite.js [lite 目录，默认 ../lite] [服务器地址]
const fs = require('fs'), path = require('path');
const lite = path.resolve(process.argv[2] || path.join(__dirname, '..', 'lite'));
const server = process.argv[3] || process.env.CLAWD_SERVER || 'https://repository-name-clawd-server.onrender.com';
const man = JSON.parse(fs.readFileSync(path.join(lite, 'manifest.json'), 'utf8'));
const out = path.join(__dirname, 'page');
fs.mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'shim.js']) fs.copyFileSync(path.join(lite, f), path.join(out, f));
if (!fs.readFileSync(path.join(out, 'index.html'), 'utf8').includes('src="shim.js"')) throw new Error('lite/index.html 里没有 shim.js');
// v 用线上 manifest 的版本：之后服务器发的新页面（v 更大）照常自动更新进来
fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({ v: man.v, minShell: man.minShell || 1, server }));
console.log('页面已生成（lite v' + man.v + '，服务器：' + server + '）');
