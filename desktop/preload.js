const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desk', {
  update: cb => { ipcRenderer.on('update:ready', (e, v) => cb(v)); ipcRenderer.invoke('update:state').then(v => v && cb(v)); },
  install: () => ipcRenderer.invoke('update:install'),
  version: () => ipcRenderer.invoke('app:version'),
  read: () => ipcRenderer.invoke('csv:read'),
  choose: () => ipcRenderer.invoke('csv:choose')
});
