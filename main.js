"use strict";
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const WebSocket = require('ws');
const settings = require('electron-settings');

// Active WebSocket client contexts mapped by tabId
// tabId -> { ws, pingTimer, reconnectTimer, isManualClose, config }
const clients = new Map();
let win;

// Safe sender to avoid exceptions if window is closed
function sendToRenderer(channel, data) {
  if (win && !win.isDestroyed() && win.webContents) {
    win.webContents.send(channel, data);
  }
}

function createWindow () {
  win = new BrowserWindow({
    width: 820,
    height: 900,
    minWidth: 640,
    minHeight: 700,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, 'icon.png')
  });

  win.setMenuBarVisibility(false);

  // Allow F12 and Ctrl+Shift+I to toggle DevTools
  win.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
      win.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  // Open external links only for safe URI schemes
  const openExternalIfSafe = (targetUrl) => {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
        shell.openExternal(targetUrl);
      }
    } catch (e) {}
  };

  // Security: Open external links in default system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternalIfSafe(url);
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, navigationUrl) => {
    if (!navigationUrl.startsWith('file://')) {
      event.preventDefault();
      openExternalIfSafe(navigationUrl);
    }
  });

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

// Parse custom headers helper (object or key: value string format)
function parseHeaders(headersInput) {
  if (!headersInput) return undefined;
  if (typeof headersInput === 'object') return headersInput;
  if (typeof headersInput === 'string') {
    const trimmed = headersInput.trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith('{')) {
      try {
        return JSON.parse(trimmed);
      } catch (e) {}
    }
    const headers = {};
    const lines = trimmed.split('\n');
    for (const line of lines) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const key = line.substring(0, idx).trim();
        const val = line.substring(idx + 1).trim();
        if (key) headers[key] = val;
      }
    }
    return Object.keys(headers).length > 0 ? headers : undefined;
  }
  return undefined;
}

// Clean up client context for a tab
function cleanupClient(tabId, preserveConfig = false) {
  if (clients.has(tabId)) {
    const ctx = clients.get(tabId);
    if (ctx.pingTimer) {
      clearInterval(ctx.pingTimer);
      ctx.pingTimer = null;
    }
    if (ctx.reconnectTimer) {
      clearTimeout(ctx.reconnectTimer);
      ctx.reconnectTimer = null;
    }
    if (ctx.ws) {
      try {
        ctx.ws.removeAllListeners();
        ctx.ws.close();
      } catch (e) {}
      ctx.ws = null;
    }
    if (!preserveConfig) {
      clients.delete(tabId);
    }
  }
}

// Start or restart heartbeat ping interval timer
function startPingTimer(ctx, tabId, pingSec) {
  if (ctx.pingTimer) {
    clearInterval(ctx.pingTimer);
    ctx.pingTimer = null;
  }
  const sec = parseInt(pingSec, 10);
  if (sec && sec > 0) {
    ctx.pingTimer = setInterval(() => {
      if (ctx.ws && ctx.ws.readyState === WebSocket.OPEN) {
        try {
          ctx.ws.ping();
          sendToRenderer('responseSent', {
            tabId,
            message: 'Ping (Heartbeat)',
            isHeartbeat: true,
            timestamp: new Date().toLocaleTimeString()
          });
        } catch (err) {}
      }
    }, sec * 1000);
  }
}

// Connect client logic with Headers, Heartbeat and Auto-reconnect
function connectClient(tabId, config) {
  cleanupClient(tabId, true);

  const targetUrl = formatWsUrl(config.url);
  if (!targetUrl) {
    sendToRenderer('responseConn', { tabId, status: 'error', message: 'URL format incorrect' });
    return;
  }

  const parsedHeaders = parseHeaders(config.headers);
  // Allow redirects only from ws:// (e.g. upgrade to wss://); prevent wss:// downgrades
  const wsOptions = { followRedirects: targetUrl.startsWith('ws://') };
  if (parsedHeaders) {
    wsOptions.headers = parsedHeaders;
  }

  const ctx = {
    ws: null,
    pingTimer: null,
    reconnectTimer: null,
    isManualClose: false,
    hasError: false,
    config: { ...config, targetUrl, parsedHeaders }
  };
  clients.set(tabId, ctx);

  try {
    const client = new WebSocket(targetUrl, config.subProtocols, wsOptions);
    ctx.ws = client;

    client.on('open', () => {
      const protocolInfo = client.protocol ? ` (Protocol: ${client.protocol})` : '';
      sendToRenderer('responseConn', {
        tabId,
        status: 'connected',
        message: 'Connected' + protocolInfo,
        protocol: client.protocol || ''
      });

      // Periodic heartbeat ping if configured
      startPingTimer(ctx, tabId, config.pingInterval);
    });

    client.on('pong', () => {
      sendToRenderer('responseMessage', {
        tabId,
        data: 'Pong (Heartbeat Ack)',
        isHeartbeat: true,
        isBinary: false,
        timestamp: new Date().toLocaleTimeString()
      });
    });

    client.on('message', (data, isBinary) => {
      if (isBinary) {
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
        sendToRenderer('responseMessage', {
          tabId,
          data: buf.toString('hex'),
          isBinary: true,
          binarySize: buf.length,
          timestamp: new Date().toLocaleTimeString()
        });
      } else {
        const textData = data.toString();
        sendToRenderer('responseMessage', {
          tabId,
          data: textData,
          isBinary: false,
          timestamp: new Date().toLocaleTimeString()
        });
      }
    });

    client.on('error', (error) => {
      ctx.hasError = true;
      sendToRenderer('responseConn', {
        tabId,
        status: 'error',
        message: 'WebSocket error - check URL, Protocol or Server: ' + (error.message || '')
      });
    });

    client.on('close', (code, reason) => {
      if (ctx.pingTimer) {
        clearInterval(ctx.pingTimer);
        ctx.pingTimer = null;
      }
      ctx.ws = null;

      const reasonText = reason && reason.toString() ? ` (${reason.toString()})` : '';

      if (!ctx.isManualClose && config.autoReconnect) {
        sendToRenderer('responseConn', {
          tabId,
          status: 'connecting',
          message: `Disconnected${reasonText}. Reconnecting in 3s...`
        });
        ctx.reconnectTimer = setTimeout(() => {
          if (clients.has(tabId) && !clients.get(tabId).isManualClose) {
            connectClient(tabId, config);
          }
        }, 3000);
      } else {
        clients.delete(tabId);
        if (!ctx.hasError) {
          sendToRenderer('responseConn', {
            tabId,
            status: 'disconnected',
            message: `Disconnected${reasonText}`
          });
        }
      }
    });

  } catch (error) {
    sendToRenderer('responseConn', {
      tabId,
      status: 'error',
      message: 'Connection failed: ' + error.message
    });
  }
}

// Connects to WebSocket for a given tab
ipcMain.on('connect', (event, args) => {
  let tabId = 'tab-1';
  let rawUrl = '';
  let subProtocols = undefined;
  let headers = undefined;
  let autoReconnect = false;
  let pingInterval = 0;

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
    headers = args.headers;
    autoReconnect = !!args.autoReconnect;
    pingInterval = args.pingInterval || 0;
  }

  connectClient(tabId, {
    url: rawUrl,
    subProtocols,
    headers,
    autoReconnect,
    pingInterval
  });
});

// Disconnect a tab's WebSocket
ipcMain.on('disconnect', (event, args) => {
  const tabId = typeof args === 'string' ? args : (args && args.tabId ? args.tabId : 'tab-1');
  if (clients.has(tabId)) {
    const ctx = clients.get(tabId);
    ctx.isManualClose = true;
    cleanupClient(tabId);
  }
  sendToRenderer('responseConn', {
    tabId,
    status: 'disconnected',
    message: 'Disconnected'
  });
});

// Update ping interval dynamically while connected
ipcMain.on('updatePingInterval', (event, args) => {
  if (!args || !args.tabId) return;
  const { tabId, pingInterval } = args;
  if (clients.has(tabId)) {
    const ctx = clients.get(tabId);
    if (ctx.config) {
      ctx.config.pingInterval = pingInterval;
    }
    if (ctx.ws && ctx.ws.readyState === WebSocket.OPEN) {
      startPingTimer(ctx, tabId, pingInterval);
    }
  }
});

// Send message to server for a specific tab
ipcMain.on('send', (event, args) => {
  let tabId = 'tab-1';
  let message = '';

  if (typeof args === 'string') {
    // Legacy support
    message = args;
    tabId = clients.keys().next().value || 'tab-1';
  } else if (typeof args === 'object' && args !== null) {
    tabId = args.tabId || 'tab-1';
    message = args.message || '';
  }

  const ctx = clients.get(tabId);
  const client = ctx ? ctx.ws : null;
  if (client && client.readyState === WebSocket.OPEN) {
    try {
      console.log(`[Tab ${tabId}] Sending message: ${message}`);
      client.send(message);
      sendToRenderer('responseSent', {
        tabId,
        message,
        timestamp: new Date().toLocaleTimeString()
      });
    } catch (error) {
      sendToRenderer('responseMessage', {
        tabId,
        data: 'Error sending message: ' + error.message,
        isError: true,
        timestamp: new Date().toLocaleTimeString()
      });
    }
  } else {
    sendToRenderer('responseConn', {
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
    sendToRenderer('responseSaveTabs', {
      success: true,
      message: 'All tabs saved successfully'
    });
  } catch (error) {
    sendToRenderer('responseSaveTabs', {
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
      sendToRenderer('responseLoadedTabs', tabs);
      return;
    }

    // Check legacy single-tab settings
    const hasLegacyUrl = await settings.has('url.0');
    const hasLegacyText = await settings.has('text.0');
    if (hasLegacyUrl || hasLegacyText) {
      const url = (await settings.get('url.0')) || '';
      const text = (await settings.get('text.0')) || '';
      sendToRenderer('responseLoadedTabs', [{
        id: 'tab-1',
        name: 'Tab 1',
        url: url,
        protocol: '',
        payload: text
      }]);
      return;
    }

    sendToRenderer('responseLoadedTabs', null);
  } catch (error) {
    console.error('Error loading saved tabs:', error);
    sendToRenderer('responseLoadedTabs', null);
  }
});

// Legacy single-item handlers for backward compatibility
ipcMain.on('saveURL', (event, args) => {
  try {
    settings.set('url', { 0: args });
    sendToRenderer('responseSave', 'Saved');
  } catch (error) {
    sendToRenderer('responseSave', 'Error');
  }
});

ipcMain.on('saveText', (event, args) => {
  try {
    settings.set('text', { 0: args });
    sendToRenderer('responseSaveText', 'Saved');
  } catch (error) {
    sendToRenderer('responseSaveText', 'Error');
  }
});

ipcMain.on('loadSaved', async () => {
  try {
    const hasUrl = await settings.has('url.0');
    if (hasUrl) {
      const value = await settings.get('url.0');
      if (value !== undefined) sendToRenderer('responseSavedURL', value);
    }
    const hasText = await settings.has('text.0');
    if (hasText) {
      const value = await settings.get('text.0');
      if (value !== undefined) sendToRenderer('responseSavedText', value);
    }
  } catch (error) {
    sendToRenderer('responseSave', 'Error');
  }
});

// --- Local WebSocket Test / Mock Server ---
let testServer = null;
let testServerPort = 8080;
let testServerMode = 'envelope'; // 'envelope' | 'echo' | 'broadcast'
const connectedClients = new Set();

function broadcastServerStatus(extraMessage = '') {
  sendToRenderer('responseTestServer', {
    running: !!testServer,
    port: testServerPort,
    mode: testServerMode,
    clientCount: connectedClients.size,
    url: testServer ? `ws://localhost:${testServerPort}` : '',
    message: extraMessage
  });
}

function startTestServer(options = {}) {
  const preferredPort = parseInt(options.port, 10) || 8080;
  testServerMode = options.mode || testServerMode || 'envelope';

  return new Promise((resolve, reject) => {
    if (testServer) {
      return resolve({
        running: true,
        port: testServerPort,
        mode: testServerMode,
        clientCount: connectedClients.size,
        url: `ws://localhost:${testServerPort}`
      });
    }

    connectedClients.clear();

    function tryListen(port) {
      const wss = new WebSocket.Server({ host: '127.0.0.1', port }, () => {
        testServer = wss;
        testServerPort = port;
        console.log(`[TestServer] Mock WebSocket server running on ws://localhost:${port} (mode: ${testServerMode})`);
        resolve({
          running: true,
          port,
          mode: testServerMode,
          clientCount: 0,
          url: `ws://localhost:${port}`
        });
      });

      wss.on('connection', (ws, req) => {
        connectedClients.add(ws);
        console.log(`[TestServer] Client connected from ${req.socket.remoteAddress}. Total: ${connectedClients.size}`);
        broadcastServerStatus();

        ws.on('message', (message, isBinary) => {
          const rawText = message.toString();
          console.log(`[TestServer] (${testServerMode}) Received: ${rawText}`);

          if (testServerMode === 'echo') {
            // Raw Echo mode: reply with exact payload
            ws.send(message, { binary: isBinary });
          } else if (testServerMode === 'broadcast') {
            // Broadcast mode: transmit to all active clients
            for (const client of connectedClients) {
              if (client.readyState === WebSocket.OPEN) {
                client.send(message, { binary: isBinary });
              }
            }
          } else {
            // Structured envelope mode (default)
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
          }
        });

        ws.on('close', () => {
          connectedClients.delete(ws);
          console.log(`[TestServer] Client disconnected. Total: ${connectedClients.size}`);
          broadcastServerStatus();
        });

        ws.on('error', (err) => {
          console.error('[TestServer] Client error:', err);
          connectedClients.delete(ws);
          broadcastServerStatus();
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
      connectedClients.clear();
      return resolve({ running: false, clientCount: 0 });
    }

    try {
      for (const client of connectedClients) {
        try { client.close(); } catch (e) {}
      }
      connectedClients.clear();

      testServer.close(() => {
        testServer = null;
        console.log('[TestServer] Mock WebSocket server stopped');
        resolve({ running: false, clientCount: 0 });
      });
    } catch (e) {
      testServer = null;
      connectedClients.clear();
      resolve({ running: false, clientCount: 0 });
    }
  });
}

ipcMain.on('toggleTestServer', async (event, options = {}) => {
  try {
    if (testServer) {
      await stopTestServer();
      sendToRenderer('responseTestServer', {
        running: false,
        clientCount: 0,
        message: 'WS Server Test stopped'
      });
    } else {
      const info = await startTestServer(options);
      sendToRenderer('responseTestServer', {
        running: true,
        ...info,
        message: `WS Server Test (${info.mode}) running at ${info.url}`
      });
    }
  } catch (err) {
    sendToRenderer('responseTestServer', {
      running: false,
      clientCount: 0,
      error: err.message,
      message: 'Failed to start WS Server: ' + err.message
    });
  }
});

ipcMain.on('setTestServerMode', (event, mode) => {
  if (['envelope', 'echo', 'broadcast'].includes(mode)) {
    testServerMode = mode;
    broadcastServerStatus(`Mock Server mode changed to: ${mode}`);
  }
});

ipcMain.on('getTestServerStatus', () => {
  broadcastServerStatus();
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
      for (const client of connectedClients) {
        try { client.close(); } catch (e) {}
      }
      connectedClients.clear();
      testServer.close();
    } catch (e) {}
    testServer = null;
  }

  // Cleanly close all open WebSocket connections
  for (const tabId of clients.keys()) {
    cleanupClient(tabId);
  }
  clients.clear();

  if (process.platform !== 'darwin') {
    app.quit();
  }
});
