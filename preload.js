const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mate', {
  init: () => ipcRenderer.invoke('init'),
  setPos: (x, y) => ipcRenderer.send('set-pos', { x, y }),
  setIgnore: (b) => ipcRenderer.send('set-ignore', b),
  dragStart: () => ipcRenderer.send('drag-start'),
  dragEnd: () => ipcRenderer.invoke('drag-end'),
  contextMenu: () => ipcRenderer.send('context-menu'),
  trayIcon: (d) => ipcRenderer.send('tray-icon', d),
  readSound: (f) => ipcRenderer.invoke('read-sound', f),
  on: (ch, cb) => { if (['cursor', 'env', 'settings', 'character', 'action', 'platforms'].includes(ch)) ipcRenderer.on(ch, (_e, d) => cb(d)); },
  rig: {
    chars: () => ipcRenderer.invoke('rig-chars'),
    load: (id) => ipcRenderer.invoke('rig-load', id),
    save: (id, rig) => ipcRenderer.invoke('rig-save', id, rig),
  },
  test: {
    shot: (n) => ipcRenderer.invoke('test-shot', n),
    switchChar: (id) => ipcRenderer.invoke('test-switch', id),
    scale: (s) => ipcRenderer.invoke('test-scale', s),
    env: () => ipcRenderer.invoke('test-env'),
    helper: () => ipcRenderer.invoke('test-helper'),
    editor: () => ipcRenderer.invoke('test-editor'),
    done: (r) => ipcRenderer.send('test-done', r),
  },
});
