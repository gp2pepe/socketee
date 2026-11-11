"use strict";
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Send IPC actions
  connect: (data) => ipcRenderer.send('connect', data),
  disconnect: (data) => ipcRenderer.send('disconnect', data),
  send: (data) => ipcRenderer.send('send', data),
  saveTabs: (data) => ipcRenderer.send('saveTabs', data),
  loadTabs: () => ipcRenderer.send('loadTabs'),
  toggleTestServer: (data) => ipcRenderer.send('toggleTestServer', data),
  setTestServerMode: (mode) => ipcRenderer.send('setTestServerMode', mode),
  getTestServerStatus: () => ipcRenderer.send('getTestServerStatus'),
  updatePingInterval: (data) => ipcRenderer.send('updatePingInterval', data),

  // Listeners with unsubscribe support
  onResponseConn: (callback) => {
    const handler = (event, args) => callback(args);
    ipcRenderer.on('responseConn', handler);
    return () => ipcRenderer.removeListener('responseConn', handler);
  },
  onResponseMessage: (callback) => {
    const handler = (event, args) => callback(args);
    ipcRenderer.on('responseMessage', handler);
    return () => ipcRenderer.removeListener('responseMessage', handler);
  },
  onResponseSent: (callback) => {
    const handler = (event, args) => callback(args);
    ipcRenderer.on('responseSent', handler);
    return () => ipcRenderer.removeListener('responseSent', handler);
  },
  onResponseSaveTabs: (callback) => {
    const handler = (event, args) => callback(args);
    ipcRenderer.on('responseSaveTabs', handler);
    return () => ipcRenderer.removeListener('responseSaveTabs', handler);
  },
  onResponseLoadedTabs: (callback) => {
    const handler = (event, args) => callback(args);
    ipcRenderer.on('responseLoadedTabs', handler);
    return () => ipcRenderer.removeListener('responseLoadedTabs', handler);
  },
  onResponseTestServer: (callback) => {
    const handler = (event, args) => callback(args);
    ipcRenderer.on('responseTestServer', handler);
    return () => ipcRenderer.removeListener('responseTestServer', handler);
  }
});
