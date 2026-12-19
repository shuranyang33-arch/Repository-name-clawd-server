// 从 AI 版的页面生成无 AI 版页面：node build-page.js [服务器地址]
const fs = require('fs'), path = require('path');
const src = process.env.CLAWD_SRC || path.join(__dirname, '..', '..', 'clawd2', 'index.html');
const server = (process.argv[2] || process.env.CLAWD_SERVER || '').replace('repository-name-clawd-server.onrender.com', 'ywlm6o2iang2-production-51d0o10j.europe-west1.suga.run'); // 旧 Render 地址已停机，workflow 里写死的旧参数自动换新家
let html = fs.readFileSync(src, 'utf8');
html = html.replace(/<script type="application\/json" id="claude-artifacts-manifest">[\s\S]*?<\/script>\s*/, '');
html = html.replace(/<link[^>]+fonts\.googleapis[^>]*>\s*/g, '');
html = html.replace(/<script>\r?\n\{/,'<script src="shim.js"></script>\n<script>\n{');
if (!html.includes('src="shim.js"')) throw new Error('没找到主脚本，插不进 shim');
fs.mkdirSync(path.join(__dirname, 'page'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'page', 'index.html'), html);
let shim = fs.readFileSync(path.join(__dirname, 'shim.js'), 'utf8');
if (server) shim = shim.replace('__CLAWD_SERVER__', server);
fs.writeFileSync(path.join(__dirname, 'page', 'shim.js'), shim);
// 自动更新用的版本号：v 越大越新；minShell 是这版页面需要的安装包外壳版本（main.js 里的 SHELL）
fs.writeFileSync(path.join(__dirname, 'page', 'version.json'), JSON.stringify({ v: Date.now(), minShell: 3, server }));
console.log('页面已生成', server ? '（服务器：' + server + '）' : '（还没设置服务器）');
