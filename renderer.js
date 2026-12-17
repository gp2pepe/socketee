(() => {
"use strict";

// IPC API exposed via preload.js (fallback to ipcRenderer if running in legacy mode)
const socketApi = window.api || (typeof require !== 'undefined' ? (function() {
  const { ipcRenderer } = require('electron');
  return {
    connect: (d) => ipcRenderer.send('connect', d),
    disconnect: (d) => ipcRenderer.send('disconnect', d),
    send: (d) => ipcRenderer.send('send', d),
    saveTabs: (d) => ipcRenderer.send('saveTabs', d),
    loadTabs: () => ipcRenderer.send('loadTabs'),
    toggleTestServer: (d) => ipcRenderer.send('toggleTestServer', d),
    setTestServerMode: (m) => ipcRenderer.send('setTestServerMode', m),
    getTestServerStatus: () => ipcRenderer.send('getTestServerStatus'),
    onResponseConn: (cb) => ipcRenderer.on('responseConn', (e, a) => cb(a)),
    onResponseMessage: (cb) => ipcRenderer.on('responseMessage', (e, a) => cb(a)),
    onResponseSent: (cb) => ipcRenderer.on('responseSent', (e, a) => cb(a)),
    onResponseSaveTabs: (cb) => ipcRenderer.on('responseSaveTabs', (e, a) => cb(a)),
    onResponseLoadedTabs: (cb) => ipcRenderer.on('responseLoadedTabs', (e, a) => cb(a)),
    onResponseTestServer: (cb) => ipcRenderer.on('responseTestServer', (e, a) => cb(a))
  };
})() : {
  connect: () => {},
  disconnect: () => {},
  send: () => {},
  saveTabs: () => {},
  loadTabs: () => {},
  toggleTestServer: () => {},
  setTestServerMode: () => {},
  getTestServerStatus: () => {},
  onResponseConn: () => {},
  onResponseMessage: () => {},
  onResponseSent: () => {},
  onResponseSaveTabs: () => {},
  onResponseLoadedTabs: () => {},
  onResponseTestServer: () => {}
});

// State Management
let tabs = [];
let activeTabId = null;
let tabCounter = 1;
let autoSaveTimer = null;
let historyFilterMode = 'all'; // 'all' | 'in' | 'out'
let historySearchQuery = '';
let mockServerRunning = false;
let lastMockServerStatus = null;

// Translation helper with safe fallback
function tr(key, params) {
  if (typeof window !== 'undefined' && window.t) {
    return window.t(key, params);
  }
  return key;
}

// Helper to create a new tab model
function createTabModel(data = {}) {
  const id = data.id || `tab-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const count = tabCounter++;
  return {
    id: id,
    name: data.name || tr('tabs.defaultTabName', { n: count }),
    url: data.url || '',
    protocol: data.protocol || '',
    headers: data.headers || '',
    pingInterval: data.pingInterval || 0,
    autoReconnect: !!data.autoReconnect,
    payload: data.payload || '{\n  "operation": "ping",\n  "timestamp": ' + Date.now() + '\n}',
    status: 'disconnected', // 'disconnected' | 'connecting' | 'connected' | 'error'
    statusMessage: tr('status.notConnected'),
    latestResponse: null, // { raw: string, isJson: boolean, json: any, isBinary?: boolean, binarySize?: number, timestamp: string }
    viewMode: data.viewMode || 'auto', // 'auto' | 'json' | 'raw'
    history: [] // [{ type: 'in' | 'out', data: string, timestamp: string, isJson: boolean, isBinary?: boolean, binarySize?: number }]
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
    $text.text(tr('header.themeLight'));
  } else {
    $icon.text('🌙');
    $text.text(tr('header.themeDark'));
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
function saveTabsToStorage(silent = false) {
  syncActiveTabFromUI();

  const dataToSave = tabs.map(t => ({
    id: t.id,
    name: t.name,
    url: t.url,
    protocol: t.protocol,
    headers: t.headers,
    pingInterval: t.pingInterval,
    autoReconnect: t.autoReconnect,
    payload: t.payload,
    viewMode: t.viewMode
  }));

  socketApi.saveTabs(dataToSave);
  if (!silent) {
    showToast(tr('toast.savingTabs'));
  }
}

// Auto-save debounced on input changes
function triggerAutoSave() {
  if (autoSaveTimer) clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    saveTabsToStorage(true);
  }, 1200);
}

// Render Tabs Navigation Bar
function renderTabsNav() {
  const $tabsList = $('#tabsList');
  $tabsList.empty();

  tabs.forEach(tab => {
    const isActive = tab.id === activeTabId;
    const dotClass = tab.status; // 'connected' | 'connecting' | 'error' | 'disconnected'
    const closeBtnHtml = tabs.length > 1
      ? `<button class="tab-close-btn" data-id="${tab.id}" title="${tr('tabs.closeTabTitle')}">&times;</button>`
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
  tab.headers = document.getElementById('wsHeadersInput').value;
  tab.pingInterval = parseInt(document.getElementById('wsPingInterval').value, 10) || 0;
  tab.autoReconnect = document.getElementById('wsAutoReconnect').checked;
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
  document.getElementById('wsHeadersInput').value = tab.headers || '';
  document.getElementById('wsPingInterval').value = String(tab.pingInterval || 0);
  document.getElementById('wsAutoReconnect').checked = !!tab.autoReconnect;
  document.getElementById('textPayload').value = tab.payload;
  updatePayloadHighlight();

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

  if (tab.status === 'connected') {
    $statusText.text(tr('status.connected'));
    $btnConnect.text(tr('connection.btnDisconnect')).removeClass('btn-primary-custom').addClass('btn-disconnect').prop('disabled', false);
    $btnSend.prop('disabled', false);
    $connMsg.text(tab.statusMessage || tr('status.connectedMessage')).css('color', 'var(--success-color)');
  } else if (tab.status === 'connecting') {
    $statusText.text(tr('status.connecting'));
    $btnConnect.text(tr('connection.btnConnecting')).prop('disabled', true);
    $btnSend.prop('disabled', true);
    $connMsg.text(tab.statusMessage || tr('status.connecting')).css('color', 'var(--warning-color)');
  } else if (tab.status === 'error') {
    $statusText.text(tr('status.error'));
    $btnConnect.text(tr('connection.btnConnect')).removeClass('btn-disconnect').addClass('btn-primary-custom').prop('disabled', false);
    $btnSend.prop('disabled', true);
    $connMsg.text(tab.statusMessage || tr('status.connectionError')).css('color', 'var(--danger-color)');
  } else {
    $statusText.text(tr('status.notConnected'));
    $btnConnect.text(tr('connection.btnConnect')).removeClass('btn-disconnect').addClass('btn-primary-custom').prop('disabled', false);
    $btnSend.prop('disabled', true);
    $connMsg.text(tr('connection.hintDefault')).css('color', 'var(--text-muted)');
  }
}

// Render latest response with JSON / Raw / Binary / XML support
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

  const { raw, isJson, json, isBinary, binarySize } = tab.latestResponse;
  const mode = tab.viewMode;

  if (isBinary) {
    $rawOutput.show().html(`<span class="binary-badge">${tr('response.binaryBadge', { size: binarySize })}</span>\n${escapeHtml(raw)}`);
    return;
  }

  if (mode === 'json' || (mode === 'auto' && isJson)) {
    if (isJson && json !== undefined && $.fn.jsonPresenter) {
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
    $rawOutput.show().text(raw);
  }
}

// Render message history list with Filtering & Search
function renderHistory(tab) {
  const $container = $('#historyListContainer');
  const $badge = $('#historyCountBadge');
  $container.empty();

  const history = tab.history || [];
  const totalCount = history.length;

  if (totalCount === 0) {
    $badge.text(tr('history.countBadgeZero'));
    $container.html(`<div class="text-muted text-center py-2" id="emptyHistoryMsg" style="font-size: 12px;">${escapeHtml(tr('history.empty'))}</div>`);
    return;
  }

  // Filter by direction (all / in / out)
  let filtered = history.map((item, originalIndex) => ({ item, originalIndex }));

  if (historyFilterMode === 'in') {
    filtered = filtered.filter(({ item }) => item.type === 'in');
  } else if (historyFilterMode === 'out') {
    filtered = filtered.filter(({ item }) => item.type === 'out');
  }

  // Filter by search query
  if (historySearchQuery) {
    const q = historySearchQuery.toLowerCase();
    filtered = filtered.filter(({ item }) => (item.data || '').toLowerCase().includes(q));
  }

  // Update counter badge
  if (filtered.length !== totalCount) {
    $badge.text(tr('history.countFiltered', { filtered: filtered.length, total: totalCount }));
  } else {
    $badge.text(tr('history.countBadge', { count: totalCount }));
  }

  if (filtered.length === 0) {
    $container.html(`<div class="text-muted text-center py-2" id="emptyHistoryMsg" style="font-size: 12px;">${escapeHtml(tr('history.noMatches'))}</div>`);
    return;
  }

  filtered.slice(-50).reverse().forEach(({ item, originalIndex }) => {
    const isIncoming = item.type === 'in';
    const badgeClass = isIncoming ? 'in' : 'out';
    const badgeText = isIncoming ? tr('history.filterRecv') : tr('history.filterSent');
    const binaryBadge = item.isBinary ? `<span class="badge bg-warning text-dark me-1" style="font-size: 9px;">BIN ${item.binarySize || ''}B</span>` : '';

    const itemHtml = `
      <div class="history-item" data-index="${originalIndex}" title="${escapeHtml(tr('history.inspectTitle'))}">
        <span class="history-badge ${badgeClass}">${badgeText}</span>
        ${binaryBadge}
        <span class="history-snippet">${escapeHtml(item.data)}</span>
        <span class="history-time">${item.timestamp}</span>
      </div>
    `;
    $container.append(itemHtml);
  });
}

// Download file helper (Blob)
function downloadBlob(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Export history as JSON
function exportHistoryAsJson() {
  const tab = getActiveTab();
  if (!tab || !tab.history || tab.history.length === 0) {
    showToast(tr('toast.noHistoryToExport'));
    return;
  }
  const safeName = (tab.name || 'tab').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  const exportData = {
    tabName: tab.name,
    url: tab.url,
    exportedAt: new Date().toISOString(),
    transactionCount: tab.history.length,
    history: tab.history
  };
  downloadBlob(`socketee-${safeName}-history.json`, JSON.stringify(exportData, null, 2), 'application/json');
  showToast(tr('toast.historyExportedJson'));
}

// Export history as CSV
function exportHistoryAsCsv() {
  const tab = getActiveTab();
  if (!tab || !tab.history || tab.history.length === 0) {
    showToast(tr('toast.noHistoryToExport'));
    return;
  }
  const safeName = (tab.name || 'tab').toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  const headers = ['Index', 'Direction', 'Timestamp', 'IsBinary', 'Payload'];
  const rows = tab.history.map((item, idx) => {
    const dir = item.type === 'in' ? tr('history.filterRecv') : tr('history.filterSent');
    const time = item.timestamp || '';
    const isBin = item.isBinary ? 'true' : 'false';
    const payload = (item.data || '').replace(/"/g, '""');
    return `"${idx + 1}","${dir}","${time}","${isBin}","${payload}"`;
  });
  const csvContent = [headers.map(h => `"${h}"`).join(','), ...rows].join('\r\n');
  downloadBlob(`socketee-${safeName}-history.csv`, csvContent, 'text/csv;charset=utf-8;');
  showToast(tr('toast.historyExportedCsv'));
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

// Syntax highlighter for JSON payload matching .parsed-json theme
function highlightJsonSyntax(str) {
  if (!str) return '';
  let safe = str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return safe.replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?|[{}[\],:])/g,
    function (match) {
      if (/^"/.test(match)) {
        if (/:$/.test(match)) {
          const colonIdx = match.lastIndexOf(':');
          const keyPart = match.slice(0, colonIdx);
          const colonPart = match.slice(colonIdx);
          return `<span class="parsed-json-property-name">${keyPart}</span><span class="parsed-json-object-colon">${colonPart}</span>`;
        } else {
          return `<span class="parsed-json-value-string">${match}</span>`;
        }
      } else if (/^(true|false)$/.test(match)) {
        return `<span class="parsed-json-value-boolean">${match}</span>`;
      } else if (/^null$/.test(match)) {
        return `<span class="parsed-json-value-null">${match}</span>`;
      } else if (/^-?\d/.test(match)) {
        return `<span class="parsed-json-value-number">${match}</span>`;
      } else if (/[{}]/.test(match)) {
        return `<span class="parsed-json-object-bracket">${match}</span>`;
      } else if (/[[\]]/.test(match)) {
        return `<span class="parsed-json-array-bracket">${match}</span>`;
      } else if (match === ',') {
        return `<span class="parsed-json-object-comma">${match}</span>`;
      } else if (match === ':') {
        return `<span class="parsed-json-object-colon">${match}</span>`;
      }
      return match;
    }
  );
}

let payloadHighlightEnabled = true;

function updatePayloadHighlight() {
  const $textarea = $('#textPayload');
  const $highlight = $('#payloadHighlight');
  const $badge = $('#payloadJsonBadge');
  const text = $textarea.val() || '';

  if (!payloadHighlightEnabled) {
    $highlight.empty();
    $textarea.addClass('raw-mode');
    $badge.text(tr('payload.badgePlainText')).removeClass('bg-success-subtle text-success border-success').addClass('bg-light text-secondary border');
    return;
  }

  $textarea.removeClass('raw-mode');

  let isJson = false;
  try {
    JSON.parse(text);
    isJson = true;
  } catch (e) {
    const trimmed = text.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      isJson = true;
    }
  }

  if (isJson && text.trim().length > 0) {
    $badge.text(`${tr('payload.badgeJson')} ✓`).removeClass('bg-light text-secondary').addClass('bg-success-subtle text-success border border-success');
    let html = highlightJsonSyntax(text);
    if (text.endsWith('\n')) html += ' ';
    $highlight.html(html);
  } else {
    $badge.text(tr('payload.badgePlainText')).removeClass('bg-success-subtle text-success border-success').addClass('bg-light text-secondary border');
    let escaped = escapeHtml(text);
    if (text.endsWith('\n')) escaped += ' ';
    $highlight.html(escaped);
  }

  $highlight.scrollTop($textarea.scrollTop());
  $highlight.scrollLeft($textarea.scrollLeft());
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

// Duplicate Current Tab
function duplicateCurrentTab() {
  const current = getActiveTab();
  if (!current) return;
  syncActiveTabFromUI();
  const duplicated = addNewTab({
    name: tr('tabs.copySuffix', { name: current.name }),
    url: current.url,
    protocol: current.protocol,
    headers: current.headers,
    pingInterval: current.pingInterval,
    autoReconnect: current.autoReconnect,
    payload: current.payload,
    viewMode: current.viewMode
  });
  showToast(tr('toast.tabDuplicated', { name: duplicated.name }));
}

// Close Tab
function closeTab(tabId) {
  if (tabs.length <= 1) return;

  // Disconnect if connected
  socketApi.disconnect({ tabId });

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
  saveTabsToStorage(true);
}

// --- Event Listeners Initialization ---

$(document).ready(() => {
  // Initialize Bootstrap tooltips if available
  if (typeof bootstrap !== 'undefined' && bootstrap.Tooltip) {
    const tooltipTriggerList = document.querySelectorAll('[data-bs-toggle="tooltip"]');
    [...tooltipTriggerList].forEach(el => new bootstrap.Tooltip(el));
  }

  // Initialize theme
  initTheme();

  // Initialize i18n
  if (typeof window !== 'undefined' && window.i18n) {
    window.i18n.init();
    window.i18n.onLanguageChange(() => {
      const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(currentTheme);
      $('#btnTogglePayloadHighlight').text(payloadHighlightEnabled ? tr('payload.colorOn') : tr('payload.colorOff'));
      updatePayloadHighlight();
      if (lastMockServerStatus) {
        updateMockServerUI(lastMockServerStatus);
      }
      renderTabsNav();
      renderActiveTab();
    });
  }

  // Mock Server dropdown start/stop button
  $('#btnToggleServerAction').on('click', () => {
    const port = parseInt($('#mockServerPort').val(), 10) || 8080;
    const mode = $('#mockServerMode').val() || 'envelope';
    socketApi.toggleTestServer({ port, mode });
  });

  // Mock Server mode change on the fly
  $('#mockServerMode').on('change', function() {
    const newMode = $(this).val();
    if (mockServerRunning) {
      socketApi.setTestServerMode(newMode);
    }
  });

  // Request test server status on startup
  socketApi.getTestServerStatus();

  // Theme toggle button
  $('#btnThemeToggle').on('click', () => {
    toggleTheme();
  });

  // Initialize default tab immediately so UI and buttons are interactive right away
  if (tabs.length === 0) {
    tabs = [createTabModel({ name: tr('tabs.defaultTabName', { n: 1 }), url: 'localhost:8080/websocket' })];
    activeTabId = tabs[0].id;
    renderTabsNav();
    renderActiveTab();
  }

  // Request loaded tabs on start
  socketApi.loadTabs();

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

  // Duplicate current tab button
  $('#btnDuplicateTab').on('click', () => {
    duplicateCurrentTab();
  });

  // Save All Tabs button
  $('#btnSaveAllTabs').on('click', () => {
    saveTabsToStorage();
  });

  // Save Current Tab button
  $('#btnSaveCurrentTab').on('click', () => {
    saveTabsToStorage();
  });

  // Advanced Options toggle accordion
  $('#btnToggleAdvanced').on('click', () => {
    const $container = $('#advancedOptionsContainer');
    const $arrow = $('#advancedToggleArrow');
    if ($container.is(':visible')) {
      $container.slideUp(150);
      $arrow.text('▶');
    } else {
      $container.slideDown(150);
      $arrow.text('▼');
    }
  });

  // Connect / Disconnect button
  $('#btnConnect').on('click', () => {
    const tab = getActiveTab();
    if (!tab) return;

    syncActiveTabFromUI();

    if (tab.status === 'connected') {
      socketApi.disconnect({ tabId: tab.id });
    } else {
      tab.status = 'connecting';
      tab.statusMessage = 'Connecting...';
      updateTabStatusUI(tab);
      renderTabsNav();

      socketApi.connect({
        tabId: tab.id,
        url: tab.url,
        protocol: tab.protocol,
        headers: tab.headers,
        autoReconnect: tab.autoReconnect,
        pingInterval: tab.pingInterval
      });
    }
  });

  // Send Message button
  $('#btnSend').on('click', () => {
    const tab = getActiveTab();
    if (!tab || tab.status !== 'connected') return;

    syncActiveTabFromUI();
    const message = tab.payload;

    socketApi.send({
      tabId: tab.id,
      message: message
    });
  });

  // Toggle JSON syntax highlighting
  $('#btnTogglePayloadHighlight').on('click', function() {
    payloadHighlightEnabled = !payloadHighlightEnabled;
    $(this).text(payloadHighlightEnabled ? tr('payload.colorOn') : tr('payload.colorOff'));
    updatePayloadHighlight();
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
      updatePayloadHighlight();
      triggerAutoSave();
    } catch (e) {
      showToast(tr('toast.invalidJson', { error: e.message }));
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
    updatePayloadHighlight();
    triggerAutoSave();
  });

  // Copy payload to clipboard
  $('#btnCopyPayload').on('click', () => {
    const text = $('#textPayload').val();
    if (text) {
      navigator.clipboard.writeText(text).then(() => {
        showToast(tr('toast.payloadCopied'));
      }).catch(() => {
        showToast(tr('toast.copyError'));
      });
    }
  });

  // Copy response to clipboard
  $('#btnCopyResponse').on('click', () => {
    const tab = getActiveTab();
    if (tab && tab.latestResponse && tab.latestResponse.raw) {
      navigator.clipboard.writeText(tab.latestResponse.raw).then(() => {
        showToast(tr('toast.responseCopied'));
      }).catch(() => {
        showToast(tr('toast.copyError'));
      });
    } else {
      showToast(tr('toast.noResponseToCopy'));
    }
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
    triggerAutoSave();
  });

  // Clear latest response
  $('#btnClearResponse').on('click', () => {
    const tab = getActiveTab();
    if (!tab) return;
    tab.latestResponse = null;
    renderResponseContent(tab);
  });

  // History Filter switcher (All / RECV / SENT)
  $('#historyFilterGroup').on('click', 'button', function() {
    historyFilterMode = $(this).data('filter');
    $('#historyFilterGroup button').removeClass('active');
    $(this).addClass('active');
    const tab = getActiveTab();
    if (tab) renderHistory(tab);
  });

  // History real-time search input
  $('#historySearchInput').on('input', function() {
    historySearchQuery = $(this).val().trim();
    const tab = getActiveTab();
    if (tab) renderHistory(tab);
  });

  // Export History as JSON
  $('#btnExportJson').on('click', () => {
    exportHistoryAsJson();
  });

  // Export History as CSV
  $('#btnExportCsv').on('click', () => {
    exportHistoryAsCsv();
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
      isBinary: item.isBinary,
      binarySize: item.binarySize,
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
        triggerAutoSave();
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

  // Auto-save listeners on input changes
  $('#wsUrlInput, #wsProtocolInput, #wsHeadersInput').on('input', triggerAutoSave);
  $('#textPayload').on('input', function() {
    updatePayloadHighlight();
    triggerAutoSave();
  });
  $('#textPayload').on('scroll', function() {
    $('#payloadHighlight').scrollTop($(this).scrollTop());
    $('#payloadHighlight').scrollLeft($(this).scrollLeft());
  });

  $('#wsPingInterval').on('change', function() {
    const tab = getActiveTab();
    if (tab) {
      tab.pingInterval = parseInt($(this).val(), 10) || 0;
      socketApi.updatePingInterval({ tabId: tab.id, pingInterval: tab.pingInterval });
    }
    triggerAutoSave();
  });
  $('#wsAutoReconnect').on('change', triggerAutoSave);

  // Keyboard Shortcuts:
  // 1. Tab to indent & Ctrl + Enter to send message
  $('#textPayload').on('keydown', function(e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = this.selectionStart;
      const end = this.selectionEnd;
      const val = this.value;
      this.value = val.substring(0, start) + '  ' + val.substring(end);
      this.selectionStart = this.selectionEnd = start + 2;
      updatePayloadHighlight();
      triggerAutoSave();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      $('#btnSend').click();
    }
  });

  // 2. Global Shortcuts: Ctrl+T, Ctrl+W, Ctrl+S
  $(document).on('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === 't') {
        e.preventDefault();
        addNewTab();
      } else if (key === 'w') {
        e.preventDefault();
        if (activeTabId) closeTab(activeTabId);
      } else if (key === 's') {
        e.preventDefault();
        saveTabsToStorage();
      }
    }
  });
});

const MAX_TAB_HISTORY = 1000;

function pushTabHistory(tab, entry) {
  tab.history.push(entry);
  if (tab.history.length > MAX_TAB_HISTORY) {
    tab.history.splice(0, tab.history.length - MAX_TAB_HISTORY);
  }
}

// --- IPC Receivers ---

// Connection response
socketApi.onResponseConn((args) => {
  let tabId = 'tab-1';
  let status = 'disconnected';
  let message = '';

  if (typeof args === 'string') {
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
    if (message === 'URL format incorrect') {
      targetTab.statusMessage = tr('status.urlFormatIncorrect');
    } else {
      targetTab.statusMessage = message;
    }

    if (activeTabId === tabId) {
      updateTabStatusUI(targetTab);
    }
    renderTabsNav();
  }
});

// Message response received from WebSocket server
socketApi.onResponseMessage((args) => {
  let tabId = activeTabId;
  let rawData = '';
  let timestamp = new Date().toLocaleTimeString();
  let isBinary = false;
  let binarySize = 0;

  if (typeof args === 'string') {
    rawData = args;
  } else if (typeof args === 'object' && args !== null) {
    tabId = args.tabId || activeTabId;
    rawData = args.data !== undefined ? args.data : '';
    timestamp = args.timestamp || timestamp;
    isBinary = !!args.isBinary;
    binarySize = args.binarySize || 0;
  }

  const targetTab = tabs.find(t => t.id === tabId);
  if (!targetTab) return;

  // Detect whether response is valid JSON or Raw/XML/String
  let isJson = false;
  let parsedJson = null;

  if (!isBinary) {
    try {
      parsedJson = JSON.parse(rawData);
      if (typeof parsedJson === 'object' && parsedJson !== null) {
        isJson = true;
      }
    } catch (e) {
      isJson = false;
    }
  }

  // Update tab latest response (for actual data messages, not heartbeat pongs)
  if (!args || !args.isHeartbeat) {
    targetTab.latestResponse = {
      raw: rawData,
      isJson: isJson,
      json: parsedJson,
      isBinary: isBinary,
      binarySize: binarySize,
      timestamp: timestamp
    };
  }

  // Append to tab history (bounded to prevent unbounded memory growth)
  pushTabHistory(targetTab, {
    type: 'in',
    data: rawData,
    timestamp: timestamp,
    isJson: isJson,
    isBinary: isBinary,
    binarySize: binarySize
  });

  if (activeTabId === tabId) {
    if (!args || !args.isHeartbeat) {
      renderResponseContent(targetTab);
    }
    renderHistory(targetTab);
  }
});

// Message sent confirmation
socketApi.onResponseSent((args) => {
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

  pushTabHistory(targetTab, {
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
socketApi.onResponseLoadedTabs((loadedTabs) => {
  if (Array.isArray(loadedTabs) && loadedTabs.length > 0) {
    tabs = loadedTabs.map(t => createTabModel(t));
    activeTabId = tabs[0].id;
  } else {
    tabs = [createTabModel({ name: tr('tabs.defaultTabName', { n: 1 }), url: 'localhost:8080/websocket' })];
    activeTabId = tabs[0].id;
  }
  renderTabsNav();
  renderActiveTab();
});

// Tab save confirmation toast
socketApi.onResponseSaveTabs((res) => {
  if (res && res.success) {
    showToast(tr('toast.tabsSaved'));
  } else {
    showToast(res ? res.message : tr('toast.tabsSaveError'));
  }
});

// Helper to update mock server UI
function updateMockServerUI(res) {
  const $btn = $('#btnTestServerDropdown');
  const $text = $('#testServerText');
  const $toggleBtn = $('#btnToggleServerAction');
  const $clientsBadge = $('#mockServerClientsBadge');
  const $portInput = $('#mockServerPort');
  const $modeSelect = $('#mockServerMode');

  if (res && res.running) {
    mockServerRunning = true;
    $btn.addClass('btn-server-active');
    const count = res.clientCount || 0;
    $text.text(tr('header.mockServerActive', { port: res.port, count }));
    $toggleBtn.text(tr('mockServer.btnStop')).removeClass('btn-primary-custom').addClass('btn-disconnect');
    $clientsBadge.text(tr('mockServer.clientsConnected', { count }));
    $portInput.prop('disabled', true);
    if (res.mode) $modeSelect.val(res.mode);
  } else {
    mockServerRunning = false;
    $btn.removeClass('btn-server-active');
    $text.text(tr('header.mockServerDropdown'));
    $toggleBtn.text(tr('mockServer.btnStart')).removeClass('btn-disconnect').addClass('btn-primary-custom');
    $clientsBadge.text(tr('mockServer.clientsZero'));
    $portInput.prop('disabled', false);
  }
}

// Mock WebSocket Test Server response
socketApi.onResponseTestServer((res) => {
  lastMockServerStatus = res;
  updateMockServerUI(res);

  if (res && res.running) {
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
    if (res && res.message) showToast(res.message);
  }

  if (res && res.error) {
    showToast(`Error: ${res.error}`);
  }
});

})();
