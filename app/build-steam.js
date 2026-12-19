// 出 Steam 版：node build-steam.js [appId]
// 生成 steam.flag → 生成页面 → electron-builder 打到 dist-steam/win-unpacked → 换图标 → 删掉 steam.flag
// 不带 Clawd.exe 过渡副本，不出 zip / 安装包（Steam 直接用文件夹）。appId 不填就是 0（本地测试，跳过 Steam 检查）。
const { execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const appId = Number(process.argv[2] || 0) | 0;
const flag = path.join(__dirname, 'steam.flag');
const run = c => execSync(c, { stdio: 'inherit', cwd: __dirname });
fs.writeFileSync(flag, JSON.stringify({ appId }));
try {
  run('node build-page.js https://ywlm6o2iang2-production-51d0o10j.europe-west1.suga.run');
  run('npx electron-builder --win dir --x64 -c.directories.output=dist-steam');
  run('node seticon.mjs dist-steam/win-unpacked/Xiaoqian.exe icon.ico');
  console.log('\nSteam 版已生成：app/dist-steam/win-unpacked （appId=' + appId + '）');
} finally { try { fs.unlinkSync(flag); } catch {} }
