const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('jarvis', {
  minimize: () => ipcRenderer.invoke('minimize'),
  maximize: () => ipcRenderer.invoke('maximize'),
  close: () => ipcRenderer.invoke('close'),
  isMaximized: () => ipcRenderer.invoke('isMaximized'),
  getPorts: () => ipcRenderer.invoke('get-ports'),
  selectAudio: () => ipcRenderer.invoke('select-audio'),
  saveFile: (opts) => ipcRenderer.invoke('save-file', opts)
});
