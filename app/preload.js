const { contextBridge, ipcRenderer, webUtils } = require('electron'); // sandbox 下只有 electron 子集可用，这里用到的都在子集里
contextBridge.exposeInMainWorld('lite', {
  invoke: (ch, ...a) => ipcRenderer.invoke(ch, ...a),
  pathFor: f => { try { return (webUtils && webUtils.getPathForFile(f)) || ''; } catch { return ''; } },
  // 自动更新：外壳下载好新页面后通知页面
  onUpdate: cb => { ipcRenderer.removeAllListeners('lite-update'); ipcRenderer.on('lite-update', (_e, d) => cb(d)); },
  version: '1.3.18'
});
