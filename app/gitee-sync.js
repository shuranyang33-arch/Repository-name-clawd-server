// 发布后同步 Gitee 国内镜像：node app/gitee-sync.js <xiaoqian-win.zip> [xiaoqian-setup.exe]
// 环境变量：GITEE_TOKEN（必填，GitHub Secrets；不要写进代码/聊天）、TAG（如 v1.3.19，必填）、
//   GITEE_REPO（默认 XIAOQIANhome/xiaoqian-download）、CN_SETUP_URL（可选，国内直链单文件地址，见下）
// 规则：
// - Gitee 单附件上限 100MB：更新包按 90MB 分卷（≤95MB，与 release-app.js 的 mirrors 分卷一致），
//   程序自己下载拼合、整体校验大小+sha256（main.js 已实现），用户不用手动合并。
// - 安装包 134MB 超限，不能分卷给用户手动合并：≤95MB 才直传 Gitee；超限跳过并报警，
//   国内单文件直链放对象存储/网盘后，把地址填进 CN_SETUP_URL（下载页国内按钮改指它），接口已预留。
// - 同步失败只报警（::warning::）退出码 0，不撤回已发布的 GitHub 版；
//   app.json 老 url 字段保留，镜像坏了客户端自动回退 GitHub。
// - --dry-run 只分卷+算哈希不上传（本地/测试用）。
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const PART = 90 * 1024 * 1024; // ≤95MB，留余量避开 100MB 硬上限
const MAX_SINGLE = 95 * 1024 * 1024;

function planParts(size, partSize = PART) {
  if (!Number.isInteger(size) || size <= 0) throw new Error('文件大小不对：' + size);
  if (partSize > MAX_SINGLE) throw new Error('分卷不能超过 95MB');
  const parts = [];
  for (let off = 0, i = 0; off < size; off += partSize, i++)
    parts.push({ index: i, offset: off, size: Math.min(partSize, size - off) });
  return parts;
}
// 流式分卷写盘+逐卷哈希，不把整包攒内存；返回每卷 {name,size,sha256,path}
async function splitFile(file, outDir, partSize = PART) {
  const size = fs.statSync(file).size, plan = planParts(size, partSize), base = path.basename(file);
  fs.mkdirSync(outDir, { recursive: true });
  const out = [];
  for (const p of plan) {
    const name = base + '.part' + String(p.index).padStart(2, '0');
    const dest = path.join(outDir, name), hash = crypto.createHash('sha256');
    await new Promise((res, rej) => {
      const rs = fs.createReadStream(file, { start: p.offset, end: p.offset + p.size - 1 });
      const ws = fs.createWriteStream(dest);
      rs.on('data', c => hash.update(c)); rs.on('error', rej); ws.on('error', rej); ws.on('finish', res);
      rs.pipe(ws);
    });
    const got = fs.statSync(dest).size;
    if (got !== p.size) throw new Error(name + ' 大小不对：' + got + ' ≠ ' + p.size);
    out.push({ name, size: p.size, sha256: hash.digest('hex'), path: dest });
  }
  if (out.reduce((a, p) => a + p.size, 0) !== size) throw new Error('分卷总大小和原包不一致');
  return out;
}
async function api(token, method, url, body) {
  const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify({ access_token: token, ...body }) : undefined });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { ok: r.ok, status: r.status, json, text };
}
async function ensureRelease(token, repo, tag) {
  const base = 'https://gitee.com/api/v5/repos/' + repo;
  let r = await api(token, 'POST', base + '/releases', { tag_name: tag, name: '小钳 ' + tag,
    body: '小钳 ' + tag + ' 国内镜像。更新包分卷由程序自动拼合校验；手动安装请看下载页国内按钮说明。',
    target_commitish: 'master' });
  if (r.ok && r.json && r.json.id) return r.json;
  r = await api(token, 'GET', base + '/releases/tags/' + encodeURIComponent(tag) + '?access_token=' + encodeURIComponent(token));
  if (r.ok && r.json && r.json.id) return r.json;
  throw new Error('Gitee 建/查发行版失败 HTTP ' + r.status);
}
async function uploadOne(token, repo, releaseId, filePath) {
  const form = new FormData();
  form.append('access_token', token);
  form.append('file', new Blob([fs.readFileSync(filePath)]), path.basename(filePath));
  const r = await fetch('https://gitee.com/api/v5/repos/' + repo + '/releases/' + releaseId + '/attach_files',
    { method: 'POST', body: form });
  if (!r.ok) throw new Error('上传 ' + path.basename(filePath) + ' 失败 HTTP ' + r.status);
  return r.json().catch(() => null);
}
async function sync({ zip, setup, token, repo, tag, dryRun, log = console.log }) {
  if (!tag) throw new Error('缺 TAG');
  const parts = await splitFile(zip, path.join(path.dirname(zip), 'gitee-parts'));
  log('分卷 ' + parts.length + ' 卷：' + parts.map(p => p.name + ' ' + p.size).join('，'));
  let setupNote = '无安装包参数，跳过';
  if (setup && fs.existsSync(setup)) {
    const s = fs.statSync(setup).size;
    setupNote = s <= MAX_SINGLE ? '安装包 ≤95MB，直传 Gitee 单文件'
      : '安装包 ' + Math.round(s / 1048576) + 'MB 超 Gitee 100MB 上限，不分卷；国内单文件直链待放对象存储/网盘后填 CN_SETUP_URL' +
        (process.env.CN_SETUP_URL ? '（已填：' + process.env.CN_SETUP_URL + '）' : '（未填）');
  }
  log(setupNote);
  if (dryRun) return { parts, setupNote, dryRun: true };
  if (!token) throw new Error('缺 GITEE_TOKEN');
  const rel = await ensureRelease(token, repo, tag);
  for (const p of parts) { await uploadOne(token, repo, rel.id, p.path); log('已上传 ' + p.name); }
  if (setup && fs.existsSync(setup) && fs.statSync(setup).size <= MAX_SINGLE) {
    await uploadOne(token, repo, rel.id, setup); log('已上传安装包 ' + path.basename(setup));
  }
  log('Gitee 镜像同步完成 ' + tag + '，MIRROR_BASE=https://gitee.com/' + repo + '/releases/download/' + tag);
  return { parts, setupNote, releaseId: rel.id };
}
if (require.main === module) {
  const args = process.argv.slice(2).filter(a => a !== '--dry-run');
  sync({ zip: args[0], setup: args[1], token: process.env.GITEE_TOKEN,
    repo: process.env.GITEE_REPO || 'XIAOQIANhome/xiaoqian-download',
    tag: process.env.TAG, dryRun: process.argv.includes('--dry-run') })
    .catch(e => { // 同步失败只报警不撤回发布
      console.log('::warning::Gitee 同步失败（不影响已发布的 GitHub 版，客户端会回退 GitHub）：' + e.message);
      process.exit(0);
    });
}
module.exports = { PART, MAX_SINGLE, planParts, splitFile, sync };
