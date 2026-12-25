const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronSettings', {
  send: (payload) => ipcRenderer.send('papillon-settings', payload),
});
