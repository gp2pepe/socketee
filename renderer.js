const { ipcRenderer: ipc } = require('electron');
window.$ = window.jQuery = require('jquery');
require('./lib/jquery.jsonPresenter.js');

// State Management
let tabs = [];
let activeTabId = null;
let tabCounter = 1;

// Helper to create a new tab model
function createTabModel(data = {}) {
  const id = data.id || `tab-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const count = tabCounter++;
  return {
    id: id,
    name: data.name || `Tab ${count}`,
    url: data.url || '',
    protocol: data.protocol || '',
    payload: data.payload || '{\n  "operation": "ping",\n  "timestamp": ' + Date.now() + '\n}',
    status: 'disconnected', // 'disconnected' | 'connecting' | 'connected' | 'error'
    statusMessage: 'Not connected',
    latestResponse: null, // { raw: string, isJson: boolean, json: any, timestamp: string }
    viewMode: data.viewMode || 'auto', // 'auto' | 'json' | 'raw'
    history: [] // [{ type: 'in' | 'out', data: string, timestamp: string, isJson: boolean }]
  };
}

// Theme Management
function initTheme() {
  const savedTheme = localStorage.getItem('socketee_theme') || 'light';
  applyTheme(savedTheme);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.setAttribute('data-bs-theme', theme);
  localStorage.setItem('socketee_theme', theme);
  const $icon = $('#themeToggleIcon');
  const $text = $('#themeToggleText');
  if (theme === 'dark') {
    $icon.text('☀️');
    $text.text('Light');
  } else {
    $icon.text('🌙');
    $text.text('Dark');
  }
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  applyTheme(newTheme);
}

// Expose theme functions on window
window.toggleTheme = toggleTheme;
window.applyTheme = applyTheme;

// Show Toast Notification
function showToast(message, duration = 2500) {
  const toast = document.getElementById('appToast');
  if (!toast) return;
  toast.textContent = message;
  toast.style.display = 'block';
  setTimeout(() => {
    toast.style.display = 'none';
  }, duration);
}

// Get active tab object
function getActiveTab() {
  return tabs.find(t => t.id === activeTabId) || null;
}

// Save all tabs to persistent settings
function saveTabsToStorage() {
  // Sync currently visible inputs to active tab model before saving
  syncActiveTabFromUI();

  const dataToSave = tabs.map(t => ({
    id: t.id,
    name: t.name,
    url: t.url,
    protocol: t.protocol,
    payload: t.payload,
    viewMode: t.viewMode
  }));

  ipc.send('saveTabs', dataToSave);
}

// Render Tabs Navigation Bar
function renderTabsNav() {
  const $tabsList = $('#tabsList');
  $tabsList.empty();

  tabs.forEach(tab => {
    const isActive = tab.id === activeTabId;
    const dotClass = tab.status; // 'connected' | 'connecting' | 'error' | 'disconnected'
    const closeBtnHtml = tabs.length > 1
      ? `<button class="tab-close-btn" data-id="${tab.id}" title="Close tab">&times;</button>`
      : '';

    const tabHtml = `
      <li class="nav-item" role="presentation">
        <button class="nav-link ${isActive ? 'active' : ''}" data-id="${tab.id}" role="tab" type="button">
          <span class="tab-status-dot ${dotClass}"></span>
          <span class="tab-title-text">${escapeHtml(tab.name)}</span>
          ${closeBtnHtml}
        </button>
      </li>
    `;
    $tabsList.append(tabHtml);
  });
}

// Sync UI fields into the active tab model
function syncActiveTabFromUI() {
  const tab = getActiveTab();
  if (!tab) return;

  tab.url = document.getElementById('wsUrlInput').value.trim();
  tab.protocol = document.getElementById('wsProtocolInput').value.trim();
  tab.payload = document.getElementById('textPayload').value;
}

// Render the Active Tab Content in the UI
function renderActiveTab() {
  const tab = getActiveTab();
  if (!tab) return;

  // Header & Name
  document.getElementById('cardTabTitle').textContent = tab.name;
  document.getElementById('tabNameInput').value = tab.name;
  document.getElementById('tabNameInput').style.display = 'none';
  document.getElementById('cardTabTitle').style.display = 'inline';

  // Inputs
  document.getElementById('wsUrlInput').value = tab.url;
  document.getElementById('wsProtocolInput').value = tab.protocol;
  document.getElementById('textPayload').value = tab.payload;

  // Status & Buttons
  updateTabStatusUI(tab);

  // View Mode buttons
  $('#viewModeGroup button').removeClass('active');
  $(`#viewModeGroup button[data-mode="${tab.viewMode}"]`).addClass('active');

  // Response & History
  renderResponseContent(tab);
  renderHistory(tab);
  renderTabsNav();
}

// Update status badge, button and labels
function updateTabStatusUI(tab) {
  const $statusPill = $('#tabStatusPill');
  const $statusDot = $statusPill.find('.tab-status-dot');
  const $statusText = $('#tabStatusText');
  const $btnConnect = $('#btnConnect');
  const $btnSend = $('#btnSend');
  const $connMsg = $('#connectionMessage');

  $statusPill.removeClass('connected connecting error disconnected').addClass(tab.status);
  $statusDot.removeClass('connected connecting error disconnected').addClass(tab.status);
  $statusText.textContent = tab.statusMessage;

  if (tab.status === 'connected') {
    $statusText.text('Connected');
    $btnConnect.text('Disconnect').removeClass('btn-primary-custom').addClass('btn-disconnect');
    $btnSend.prop('disabled', false);
    $connMsg.text(tab.statusMessage || 'Connected to WebSocket server').css('color', 'var(--success-color)');
  } else if (tab.status === 'connecting') {
    $statusText.text('Connecting...');
    $btnConnect.text('Connecting...').prop('disabled', true);
    $btnSend.prop('disabled', true);
    $connMsg.text('Connecting...').css('color', 'var(--warning-color)');
  } else if (tab.status === 'error') {
    $statusText.text('Error');
    $btnConnect.text('Connect').removeClass('btn-disconnect').addClass('btn-primary-custom').prop('disabled', false);
    $btnSend.prop('disabled', true);
    $connMsg.text(tab.statusMessage || 'Connection error').css('color', 'var(--danger-color)');
  } else {
    $statusText.text('Not connected');
    $btnConnect.text('Connect').removeClass('btn-disconnect').addClass('btn-primary-custom').prop('disabled', false);
    $btnSend.prop('disabled', true);
    $connMsg.text('Enter WebSocket URL and click Connect.').css('color', 'var(--text-muted)');
  }
}

// Render latest response with JSON / Raw / XML support
function renderResponseContent(tab) {
  const $jsonTree = $('#jsonResponseTree');
  const $rawOutput = $('#rawResponseOutput');
  const $emptyPlaceholder = $('#emptyResponsePlaceholder');

  $jsonTree.empty().hide();
  $rawOutput.empty().hide();
  $emptyPlaceholder.hide();

  if (!tab.latestResponse) {
    $emptyPlaceholder.show();
    return;
  }

  const { raw, isJson, json } = tab.latestResponse;
  const mode = tab.viewMode;

  if (mode === 'json' || (mode === 'auto' && isJson)) {
    if (isJson && json !== undefined) {
      try {
        $jsonTree.show();
        $jsonTree.jsonPresenter({
          json: json
        });
      } catch (err) {
        $rawOutput.show().text(raw);
      }
    } else {
      $rawOutput.show().text(raw);
    }
  } else {
    // Raw mode or non-JSON auto mode (handles text, strings, XML, HTML)
    $rawOutput.show().text(raw);
  }
}

// Render message history list
function renderHistory(tab) {
  const $container = $('#historyListContainer');
  $container.empty();

  if (!tab.history || tab.history.length === 0) {
    $container.html('<div class="text-muted text-center py-2" id="emptyHistoryMsg" style="font-size: 12px;">No recent transactions.</div>');
    return;
  }

  tab.history.slice(-30).reverse().forEach((item, index) => {
    const isIncoming = item.type === 'in';
    const badgeClass = isIncoming ? 'in' : 'out';
    const badgeText = isIncoming ? 'RECV' : 'SENT';

    const itemHtml = `
      <div class="history-item" data-index="${tab.history.length - 1 - index}" title="Click to view details">
        <span class="history-badge ${badgeClass}">${badgeText}</span>
        <span class="history-snippet">${escapeHtml(item.data)}</span>
        <span class="history-time">${item.timestamp}</span>
      </div>
    `;
    $container.append(itemHtml);
  });
}

// HTML Escape helper
function escapeHtml(string) {
  if (!string) return '';
  return String(string)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Switch Active Tab
function switchTab(tabId) {
  if (activeTabId === tabId) return;
  syncActiveTabFromUI();
  activeTabId = tabId;
  renderTabsNav();
  renderActiveTab();
}

// Add New Tab
function addNewTab(initialData = {}) {
  syncActiveTabFromUI();
  const newTab = createTabModel(initialData);
  tabs.push(newTab);
  activeTabId = newTab.id;
  renderTabsNav();
  renderActiveTab();
  return newTab;
}

// Close Tab
function closeTab(tabId) {
  if (tabs.length <= 1) return;

  // Disconnect if connected
  ipc.send('disconnect', { tabId });

  const index = tabs.findIndex(t => t.id === tabId);
  if (index !== -1) {
    tabs.splice(index, 1);
    if (activeTabId === tabId) {
      const nextIndex = Math.max(0, index - 1);
      activeTabId = tabs[nextIndex].id;
    }
  }

  renderTabsNav();
  renderActiveTab();
  saveTabsToStorage();
}

// --- Event Listeners Initialization ---

$(document).ready(() => {
  // Initialize Bootstrap tooltips
  if (typeof bootstrap !== 'undefined' && bootstrap.Tooltip) {
    const tooltipTriggerList = document.querySelectorAll('[data-bs-toggle="tooltip"]');
    [...tooltipTriggerList].forEach(el => new bootstrap.Tooltip(el));
  }

  // Initialize theme
  initTheme();

  // WS Server Test button
  $('#btnTestServer').on('click', () => {
    ipc.send('toggleTestServer');
  });

  // Request test server status on startup
  ipc.send('getTestServerStatus');

  // Theme toggle button
  $('#btnThemeToggle').on('click', () => {
    toggleTheme();
  });

  // Request loaded tabs on start
  ipc.send('loadTabs');

  // Tab click switching & closing
  $('#tabsList').on('click', '.nav-link', function(e) {
    if ($(e.target).hasClass('tab-close-btn')) return;
    const tabId = $(this).data('id');
    if (tabId) switchTab(tabId);
  });

  $('#tabsList').on('click', '.tab-close-btn', function(e) {
    e.stopPropagation();
    const tabId = $(this).data('id');
    if (tabId) closeTab(tabId);
  });

  // Add new tab button
  $('#btnAddTab').on('click', () => {
    addNewTab();
  });

  // Save All Tabs button
  $('#btnSaveAllTabs').on('click', () => {
    saveTabsToStorage();
  });

  // Save Current Tab button
  $('#btnSaveCurrentTab').on('click', () => {
    saveTabsToStorage();
  });

  // Connect / Disconnect button
  $('#btnConnect').on('click', () => {
    const tab = getActiveTab();
    if (!tab) return;

    syncActiveTabFromUI();

    if (tab.status === 'connected') {
      ipc.send('disconnect', { tabId: tab.id });
    } else {
      tab.status = 'connecting';
      tab.statusMessage = 'Connecting...';
      updateTabStatusUI(tab);
      renderTabsNav();

      ipc.send('connect', {
        tabId: tab.id,
        url: tab.url,
        protocol: tab.protocol
      });
    }
  });

  // Send Message button
  $('#btnSend').on('click', () => {
    const tab = getActiveTab();
    if (!tab || tab.status !== 'connected') return;

    syncActiveTabFromUI();
    const message = tab.payload;

    ipc.send('send', {
      tabId: tab.id,
      message: message
    });
  });

  // Format JSON button
  $('#btnFormatJson').on('click', () => {
    const $payload = $('#textPayload');
    const text = $payload.val().trim();
    if (!text) return;
    try {
      const parsed = JSON.parse(text);
      $payload.val(JSON.stringify(parsed, null, 2));
      const tab = getActiveTab();
      if (tab) tab.payload = $payload.val();
    } catch (e) {
      showToast('Invalid JSON syntax: ' + e.message);
    }
  });

  // Sample JSON button
  $('#btnSampleJson').on('click', () => {
    const sample = JSON.stringify({
      operation: "query",
      name: "SocketeeClient",
      position: { x: 100, y: 200 },
      active: true,
      timestamp: new Date().toISOString()
    }, null, 2);

    $('#textPayload').val(sample);
    const tab = getActiveTab();
    if (tab) tab.payload = sample;
  });

  // View mode switcher (Auto / JSON Tree / Raw)
  $('#viewModeGroup').on('click', 'button', function() {
    const mode = $(this).data('mode');
    const tab = getActiveTab();
    if (!tab) return;

    tab.viewMode = mode;
    $('#viewModeGroup button').removeClass('active');
    $(this).addClass('active');
    renderResponseContent(tab);
  });

  // Clear latest response
  $('#btnClearResponse').on('click', () => {
    const tab = getActiveTab();
    if (!tab) return;
    tab.latestResponse = null;
    renderResponseContent(tab);
  });

  // Clear message history
  $('#btnClearHistory').on('click', () => {
    const tab = getActiveTab();
    if (!tab) return;
    tab.history = [];
    renderHistory(tab);
  });

  // Click history item to inspect
  $('#historyListContainer').on('click', '.history-item', function() {
    const index = $(this).data('index');
    const tab = getActiveTab();
    if (!tab || !tab.history || !tab.history[index]) return;

    const item = tab.history[index];
    tab.latestResponse = {
      raw: item.data,
      isJson: item.isJson,
      json: item.isJson ? JSON.parse(item.data) : null,
      timestamp: item.timestamp
    };
    renderResponseContent(tab);
  });

  // Tab Rename
  $('#btnEditTabName').on('click', () => {
    const tab = getActiveTab();
    if (!tab) return;
    const $title = $('#cardTabTitle');
    const $input = $('#tabNameInput');

    if ($input.is(':visible')) {
      const newName = $input.val().trim();
      if (newName) {
        tab.name = newName;
        $title.text(newName);
        renderTabsNav();
      }
      $input.hide();
      $title.show();
    } else {
      $input.val(tab.name).show().focus().select();
      $title.hide();
    }
  });

  $('#tabNameInput').on('keydown', function(e) {
    if (e.key === 'Enter') {
      $('#btnEditTabName').click();
    } else if (e.key === 'Escape') {
      $('#tabNameInput').hide();
      $('#cardTabTitle').show();
    }
  });
});

// --- IPC Receivers ---

// Connection response
ipc.on('responseConn', (event, args) => {
  let tabId = 'tab-1';
  let status = 'disconnected';
  let message = '';

  if (typeof args === 'string') {
    // Legacy support
    tabId = activeTabId || (tabs[0] && tabs[0].id) || 'tab-1';
    if (args === 'Connected') status = 'connected';
    else if (args.includes('Connecting')) status = 'connecting';
    else if (args.includes('error') || args.includes('Wrong') || args.includes('incorrect')) status = 'error';
    else status = 'disconnected';
    message = args;
  } else if (typeof args === 'object' && args !== null) {
    tabId = args.tabId || activeTabId;
    status = args.status || 'disconnected';
    message = args.message || '';
  }

  const targetTab = tabs.find(t => t.id === tabId);
  if (targetTab) {
    targetTab.status = status;
    targetTab.statusMessage = message;

    if (activeTabId === tabId) {
      updateTabStatusUI(targetTab);
    }
    renderTabsNav();
  }
});

// Message response received from WebSocket server
ipc.on('responseMessage', (event, args) => {
  let tabId = activeTabId;
  let rawData = '';
  let timestamp = new Date().toLocaleTimeString();

  if (typeof args === 'string') {
    rawData = args;
  } else if (typeof args === 'object' && args !== null) {
    tabId = args.tabId || activeTabId;
    rawData = args.data !== undefined ? args.data : '';
    timestamp = args.timestamp || timestamp;
  }

  const targetTab = tabs.find(t => t.id === tabId);
  if (!targetTab) return;

  // Detect whether response is valid JSON or Raw/XML/String
  let isJson = false;
  let parsedJson = null;

  try {
    parsedJson = JSON.parse(rawData);
    if (typeof parsedJson === 'object' && parsedJson !== null) {
      isJson = true;
    }
  } catch (e) {
    isJson = false;
  }

  // Update tab latest response
  targetTab.latestResponse = {
    raw: rawData,
    isJson: isJson,
    json: parsedJson,
    timestamp: timestamp
  };

  // Append to tab history
  targetTab.history.push({
    type: 'in',
    data: rawData,
    timestamp: timestamp,
    isJson: isJson
  });

  if (activeTabId === tabId) {
    renderResponseContent(targetTab);
    renderHistory(targetTab);
  }
});

// Message sent confirmation
ipc.on('responseSent', (event, args) => {
  const tabId = args.tabId || activeTabId;
  const message = args.message || '';
  const timestamp = args.timestamp || new Date().toLocaleTimeString();

  const targetTab = tabs.find(t => t.id === tabId);
  if (!targetTab) return;

  let isJson = false;
  try {
    const parsed = JSON.parse(message);
    if (typeof parsed === 'object' && parsed !== null) isJson = true;
  } catch (e) {}

  targetTab.history.push({
    type: 'out',
    data: message,
    timestamp: timestamp,
    isJson: isJson
  });

  if (activeTabId === tabId) {
    renderHistory(targetTab);
  }
});

// Saved tabs loaded on start
ipc.on('responseLoadedTabs', (event, loadedTabs) => {
  if (Array.isArray(loadedTabs) && loadedTabs.length > 0) {
    tabs = loadedTabs.map(t => createTabModel(t));
    activeTabId = tabs[0].id;
  } else {
    // Default initial tab
    tabs = [createTabModel({ name: 'Tab 1', url: 'localhost:8080/websocket' })];
    activeTabId = tabs[0].id;
  }
  renderTabsNav();
  renderActiveTab();
});

// Tab save confirmation toast
ipc.on('responseSaveTabs', (event, res) => {
  if (res && res.success) {
    showToast('Tabs saved successfully!');
  } else {
    showToast(res ? res.message : 'Error saving tabs');
  }
});

// Mock WebSocket Test Server response
ipc.on('responseTestServer', (event, res) => {
  const $btn = $('#btnTestServer');
  const $text = $('#testServerText');

  if (res && res.running) {
    $btn.addClass('btn-server-active');
    $text.text(`WS Server Test (${res.port || 8080})`);
    if (res.message) showToast(res.message);

    // Auto-fill active tab URL if empty or default
    const tab = getActiveTab();
    const $urlInput = $('#wsUrlInput');
    const currentVal = $urlInput.val().trim();
    if (!currentVal || currentVal === 'localhost:8080/websocket') {
      const targetUrl = `localhost:${res.port || 8080}`;
      $urlInput.val(targetUrl);
      if (tab) tab.url = targetUrl;
    }
  } else {
    $btn.removeClass('btn-server-active');
    $text.text('WS Server Test');
    if (res && res.message) showToast(res.message);
  }

  if (res && res.error) {
    showToast(`Error: ${res.error}`);
  }
});
