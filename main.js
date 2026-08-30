"use strict";
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const WebSocket = require('ws');
const settings = require('electron-settings');

// Active WebSocket clients mapped by tabId
const clients = new Map();
let win;

function createWindow () {
  win = new BrowserWindow({
    width: 780,
    height: 900,
    minWidth: 620,
    minHeight: 700,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    },
    icon: path.join(__dirname, 'assets/icons/png/64x64.png')
  });

  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'index.html'));
}

// Format URL helper
function formatWsUrl(url) {
  let target = (url || '').trim();
  if (!target) return '';
  if (!target.startsWith('ws://') && !target.startsWith('wss://')) {
    target = 'ws://' + target;
  }
  return target;
}

// Connects to WebSocket for a given tab
ipcMain.on('connect', (event, args) => {
  let tabId = 'tab-1';
  let rawUrl = '';
  let subProtocols = undefined;

  if (typeof args === 'string') {
    // Legacy support
    rawUrl = args;
  } else if (typeof args === 'object' && args !== null) {
    tabId = args.tabId || 'tab-1';
    rawUrl = args.url || '';
    if (args.protocol && typeof args.protocol === 'string' && args.protocol.trim().length > 0) {
      const split = args.protocol.split(',').map(p => p.trim()).filter(Boolean);
      subProtocols = split.length === 1 ? split[0] : split;
    }
  }

  const targetUrl = formatWsUrl(rawUrl);
  if (!targetUrl) {
    win.webContents.send('responseConn', { tabId, status: 'error', message: 'URL format incorrect' });
    return;
  }

  // Close existing client for this tab if open
  if (clients.has(tabId)) {
    try {
      clients.get(tabId).close();
    } catch (e) {}
    clients.delete(tabId);
  }

  try {
    const client = new WebSocket(targetUrl, subProtocols);
    clients.set(tabId, client);

    client.on('open', () => {
      const protocolInfo = client.protocol ? ` (Protocol: ${client.protocol})` : '';
      win.webContents.send('responseConn', {
        tabId,
        status: 'connected',
        message: 'Connected' + protocolInfo,
        protocol: client.protocol || ''
      });
    });

    client.on('message', (data) => {
      const textData = data.toString();
      win.webContents.send('responseMessage', {
        tabId,
        data: textData,
        timestamp: new Date().toLocaleTimeString()
      });
    });

    client.on('error', (error) => {
      win.webContents.send('responseConn', {
        tabId,
        status: 'error',
        message: 'WebSocket error - check URL, Protocol or Server: ' + (error.message || '')
      });
    });

    client.on('close', (code, reason) => {
      clients.delete(tabId);
      const reasonText = reason && reason.toString() ? ` (${reason.toString()})` : '';
      win.webContents.send('responseConn', {
        tabId,
        status: 'disconnected',
        message: `Disconnected${reasonText}`
      });
    });

  } catch (error) {
    win.webContents.send('responseConn', {
      tabId,
      status: 'error',
      message: 'Connection failed: ' + error.message
    });
  }
});

// Disconnect a tab's WebSocket
ipcMain.on('disconnect', (event, args) => {
  const tabId = typeof args === 'string' ? args : (args && args.tabId ? args.tabId : 'tab-1');
  if (clients.has(tabId)) {
    try {
      clients.get(tabId).close();
    } catch (e) {}
    clients.delete(tabId);
  }
  win.webContents.send('responseConn', {
    tabId,
    status: 'disconnected',
    message: 'Disconnected'
  });
});

// Send message to server for a specific tab
ipcMain.on('send', (event, args) => {
  let tabId = 'tab-1';
  let message = '';

  if (typeof args === 'string') {
    // Legacy support
    message = args;
    // pick first active client if legacy
    tabId = clients.keys().next().value || 'tab-1';
  } else if (typeof args === 'object' && args !== null) {
    tabId = args.tabId || 'tab-1';
    message = args.message || '';
  }

  const client = clients.get(tabId);
  if (client && client.readyState === WebSocket.OPEN) {
    try {
      console.log(`[Tab ${tabId}] Sending message: ${message}`);
      client.send(message);
      win.webContents.send('responseSent', {
        tabId,
        message,
        timestamp: new Date().toLocaleTimeString()
      });
    } catch (error) {
      win.webContents.send('responseMessage', {
        tabId,
        data: 'Error sending message: ' + error.message,
        isError: true,
        timestamp: new Date().toLocaleTimeString()
      });
    }
  } else {
    win.webContents.send('responseConn', {
      tabId,
      status: 'error',
      message: 'Cannot send: Not connected'
    });
  }
});

// Save tabs state
ipcMain.on('saveTabs', async (event, tabsData) => {
  try {
    await settings.set('savedTabs', tabsData);
    win.webContents.send('responseSaveTabs', {
      success: true,
      message: 'All tabs saved successfully'
    });
  } catch (error) {
    win.webContents.send('responseSaveTabs', {
      success: false,
      message: 'Error saving tabs: ' + error.message
    });
  }
});

// Load tabs state
ipcMain.on('loadTabs', async () => {
  try {
    const hasSaved = await settings.has('savedTabs');
    if (hasSaved) {
      const tabs = await settings.get('savedTabs');
      win.webContents.send('responseLoadedTabs', tabs);
      return;
    }

    // Check legacy single-tab settings
    const hasLegacyUrl = await settings.has('url.0');
    const hasLegacyText = await settings.has('text.0');
    if (hasLegacyUrl || hasLegacyText) {
      const url = (await settings.get('url.0')) || '';
      const text = (await settings.get('text.0')) || '';
      win.webContents.send('responseLoadedTabs', [{
        id: 'tab-1',
        name: 'Tab 1',
        url: url,
        protocol: '',
        payload: text
      }]);
      return;
    }

    win.webContents.send('responseLoadedTabs', null);
  } catch (error) {
    console.error('Error loading saved tabs:', error);
    win.webContents.send('responseLoadedTabs', null);
  }
});

// Legacy single-item handlers for backward compatibility
ipcMain.on('saveURL', (event, args) => {
  try {
    settings.set('url', { 0: args });
    win.webContents.send('responseSave', 'Saved');
  } catch (error) {
    win.webContents.send('responseSave', 'Error');
  }
});

ipcMain.on('saveText', (event, args) => {
  try {
    settings.set('text', { 0: args });
    win.webContents.send('responseSaveText', 'Saved');
  } catch (error) {
    win.webContents.send('responseSaveText', 'Error');
  }
});

ipcMain.on('loadSaved', async () => {
  try {
    const hasUrl = await settings.has('url.0');
    if (hasUrl) {
      const value = await settings.get('url.0');
      if (value !== undefined) win.webContents.send('responseSavedURL', value);
    }
    const hasText = await settings.has('text.0');
    if (hasText) {
      const value = await settings.get('text.0');
      if (value !== undefined) win.webContents.send('responseSavedText', value);
    }
  } catch (error) {
    win.webContents.send('responseSave', 'Error');
  }
});

// Local WebSocket Test / Mock Server
let testServer = null;
let testServerPort = 8080;

function startTestServer(preferredPort = 8080) {
  return new Promise((resolve, reject) => {
    if (testServer) {
      return resolve({ running: true, port: testServerPort, url: `ws://localhost:${testServerPort}` });
    }

    function tryListen(port) {
      const wss = new WebSocket.Server({ port }, () => {
        testServer = wss;
        testServerPort = port;
        console.log(`[TestServer] Mock WebSocket server running on ws://localhost:${port}`);
        resolve({ running: true, port, url: `ws://localhost:${port}` });
      });

      wss.on('connection', (ws, req) => {
        console.log(`[TestServer] Client connected from ${req.socket.remoteAddress}`);
        
        ws.on('message', (message) => {
          const rawText = message.toString();
          console.log(`[TestServer] Received: ${rawText}`);

          let parsedPayload;
          try {
            parsedPayload = JSON.parse(rawText);
          } catch (e) {
            parsedPayload = rawText;
          }

          const responseObj = {
            status: "received",
            payload: parsedPayload,
            timestamp: new Date().toISOString()
          };

          ws.send(JSON.stringify(responseObj, null, 2));
        });

        ws.on('error', (err) => {
          console.error('[TestServer] Client error:', err);
        });
      });

      wss.on('error', (err) => {
        if (err.code === 'EADDRINUSE' && port < preferredPort + 10) {
          console.warn(`[TestServer] Port ${port} in use, trying ${port + 1}...`);
          tryListen(port + 1);
        } else {
          testServer = null;
          reject(err);
        }
      });
    }

    tryListen(preferredPort);
  });
}

function stopTestServer() {
  return new Promise((resolve) => {
    if (!testServer) {
      return resolve({ running: false });
    }

    try {
      testServer.close(() => {
        testServer = null;
        console.log('[TestServer] Mock WebSocket server stopped');
        resolve({ running: false });
      });
    } catch (e) {
      testServer = null;
      resolve({ running: false });
    }
  });
}

ipcMain.on('toggleTestServer', async () => {
  try {
    if (testServer) {
      await stopTestServer();
      if (win && !win.isDestroyed()) {
        win.webContents.send('responseTestServer', { running: false, message: 'WS Server Test stopped' });
      }
    } else {
      const info = await startTestServer(8080);
      if (win && !win.isDestroyed()) {
        win.webContents.send('responseTestServer', { running: true, ...info, message: `WS Server Test running at ${info.url}` });
      }
    }
  } catch (err) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('responseTestServer', { running: false, error: err.message, message: 'Failed to start WS Server: ' + err.message });
    }
  }
});

ipcMain.on('getTestServerStatus', () => {
  if (win && !win.isDestroyed()) {
    if (testServer) {
      win.webContents.send('responseTestServer', { running: true, port: testServerPort, url: `ws://localhost:${testServerPort}` });
    } else {
      win.webContents.send('responseTestServer', { running: false });
    }
  }
});

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  // Cleanly close test server
  if (testServer) {
    try {
      testServer.close();
    } catch (e) {}
    testServer = null;
  }

  // Cleanly close all open WebSocket connections
  for (const client of clients.values()) {
    try {
      client.close();
    } catch (e) {}
  }
  clients.clear();

  if (process.platform !== 'darwin') {
    app.quit();
  }
});
