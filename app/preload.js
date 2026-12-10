const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('lite', {
  invoke: (ch, ...a) => ipcRenderer.invoke(ch, ...a),
  pathFor: f => { try { return webUtils.getPathForFile(f) || ''; } catch { return ''; } },
  // 自动更新：外壳下载好新页面后通知页面
  onUpdate: cb => { ipcRenderer.removeAllListeners('lite-update'); ipcRenderer.on('lite-update', (_e, d) => cb(d)); },
  version: '1.3.3'
});
contextBridge.exposeInMainWorld('electronAPI', {
  setFullscreen: v => ipcRenderer.invoke('setFullscreen', !!v),
  setBounds: b => ipcRenderer.invoke('setBounds', b),
  getBounds: () => ipcRenderer.invoke('getBounds')
});
