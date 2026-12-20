const { contextBridge, ipcRenderer, webUtils } = require('electron'); // sandbox 下只有 electron 子集可用，这里用到的都在子集里
// 版本号只有一个来源：app/package.json 的 version。主进程用 app.getVersion() 读出来，经 additionalArguments 传进来，
// 这里不再手写一份（以前三处手写容易漏改）。sandbox 下 preload 读不了文件，所以走参数。
const verArg = (process.argv || []).find(a => a.startsWith('--xiaoqian-version='));
contextBridge.exposeInMainWorld('lite', {
  invoke: (ch, ...a) => ipcRenderer.invoke(ch, ...a),
  pathFor: f => { try { return (webUtils && webUtils.getPathForFile(f)) || ''; } catch { return ''; } },
  // 自动更新：外壳下载好新页面后通知页面
  onUpdate: cb => { ipcRenderer.removeAllListeners('lite-update'); ipcRenderer.on('lite-update', (_e, d) => cb(d)); },
  version: verArg ? verArg.slice('--xiaoqian-version='.length) : ''
});
