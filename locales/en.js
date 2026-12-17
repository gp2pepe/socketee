(() => {
  "use strict";

  const en = {
    // App Brand & Header
    "app.title": "Socketee",
    "app.subtitle": "WebSocket Client & Inspector",
    "header.mockServerDropdown": "WS Server Test",
    "header.mockServerActive": "WS Server ({port}) • {count} client{s}",
    "header.saveAllTabs": "💾 Save All Tabs",
    "header.saveAllTabsTitle": "Save all tabs state and configurations (Ctrl+S)",
    "header.themeToggleTitle": "Toggle Light / Dark theme",
    "header.themeLight": "Light",
    "header.themeDark": "Dark",
    "header.about": "About",
    "header.survey": "Survey",

    // Mock WebSocket Server
    "mockServer.title": "Mock Server Settings",
    "mockServer.portLabel": "Port",
    "mockServer.modeLabel": "Response Mode",
    "mockServer.modeEnvelope": "Envelope ({status, payload})",
    "mockServer.modeEcho": "Raw Echo (Direct message)",
    "mockServer.modeBroadcast": "Broadcast (All clients)",
    "mockServer.clientsZero": "0 clients",
    "mockServer.clientsConnected": "{count} connected",
    "mockServer.btnStart": "Start",
    "mockServer.btnStop": "Stop",

    // Tabs Navigation & Controls
    "tabs.newTab": "+ New Tab",
    "tabs.newTabTitle": "Add new tab (Ctrl+T)",
    "tabs.closeTabTitle": "Close tab (Ctrl+W)",
    "tabs.defaultTabName": "Tab {n}",
    "tabs.copySuffix": "{name} (Copy)",
    "tabs.renameTitle": "Rename tab",
    "tabs.duplicateTitle": "Duplicate current tab",
    "tabs.saveTab": "💾 Save Tab",
    "tabs.saveTabTitle": "Save current tab",
    "tabs.namePlaceholder": "Tab Name",

    // Connection Section
    "connection.urlLabel": "WebSocket URL",
    "connection.urlPlaceholder": "ws://localhost:8080/websocket or wss://echo.example.com",
    "connection.protocolLabel": "Sub-Protocol",
    "connection.optLabel": "(opt)",
    "connection.protocolPlaceholder": "e.g. graphql-ws",
    "connection.btnConnect": "Connect",
    "connection.btnDisconnect": "Disconnect",
    "connection.btnConnecting": "Connecting...",
    "connection.hintDefault": "Enter WebSocket URL and click Connect.",
    "connection.advancedOptions": "Advanced Options",

    // Advanced Options
    "advanced.customHeadersLabel": "Custom HTTP Headers",
    "advanced.customHeadersHelp": "(Key: Value per line or JSON)",
    "advanced.customHeadersPlaceholder": "Authorization: Bearer <token>\nX-Custom-Header: value",
    "advanced.pingIntervalLabel": "Heartbeat Ping Interval",
    "advanced.pingDisabled": "Disabled",
    "advanced.ping5s": "Every 5 seconds (Quick Test)",
    "advanced.ping15s": "Every 15 seconds",
    "advanced.ping30s": "Every 30 seconds",
    "advanced.ping60s": "Every 60 seconds",
    "advanced.autoReconnect": "Auto-reconnect on disconnect",

    // Message Payload Section
    "payload.title": "Message Payload",
    "payload.badgeJson": "JSON",
    "payload.badgePlainText": "Plain text",
    "payload.colorOn": "🎨 Color: ON",
    "payload.colorOff": "🎨 Color: OFF",
    "payload.colorTitle": "Toggle syntax highlighting on/off",
    "payload.btnCopy": "Copy",
    "payload.copyTitle": "Copy payload to clipboard",
    "payload.btnBeautify": "Beautify JSON",
    "payload.beautifyTitle": "Format JSON",
    "payload.btnSample": "Sample",
    "payload.sampleTitle": "Insert JSON sample",
    "payload.placeholder": "Message to send (JSON, XML, or plain text) - Press Ctrl+Enter to send",
    "payload.shortcutHint": "Shortcut: <kbd>Ctrl</kbd>+<kbd>Enter</kbd> to send • <kbd>Tab</kbd> to indent",
    "payload.btnSend": "Send Message",

    // Server Response Section
    "response.title": "Server Response",
    "response.viewLabel": "View:",
    "response.modeAuto": "Auto",
    "response.modeJson": "JSON Tree",
    "response.modeRaw": "Raw / XML",
    "response.btnCopy": "Copy",
    "response.copyTitle": "Copy response to clipboard",
    "response.btnClear": "Clear",
    "response.clearTitle": "Clear response",
    "response.empty": "No messages received yet for this tab.",
    "response.binaryBadge": "BINARY ({size} bytes)",

    // Message Stream History Section
    "history.title": "Message Stream History",
    "history.countBadgeZero": "0 items",
    "history.countBadge": "{count} item{s}",
    "history.countFiltered": "{filtered} of {total}",
    "history.filterAll": "All",
    "history.filterRecv": "RECV",
    "history.filterSent": "SENT",
    "history.btnExport": "Export",
    "history.exportJson": "Export as JSON",
    "history.exportCsv": "Export as CSV",
    "history.btnClear": "Clear",
    "history.clearTitle": "Clear message stream history",
    "history.searchPlaceholder": "Filter messages in real-time...",
    "history.empty": "No recent transactions.",
    "history.noMatches": "No matching transactions found.",
    "history.inspectTitle": "Click to inspect message",

    // Connection Statuses
    "status.notConnected": "Not connected",
    "status.connected": "Connected",
    "status.connecting": "Connecting...",
    "status.error": "Error",
    "status.connectedMessage": "Connected to WebSocket server",
    "status.connectionError": "Connection error",
    "status.disconnected": "Disconnected",
    "status.reconnecting": "Disconnected{reason}. Reconnecting in 3s...",
    "status.urlFormatIncorrect": "URL format incorrect",

    // Toasts & Alerts
    "toast.savingTabs": "Saving tabs...",
    "toast.tabsSaved": "Tabs saved successfully!",
    "toast.tabsSaveError": "Error saving tabs",
    "toast.tabDuplicated": "Duplicated as \"{name}\"",
    "toast.payloadCopied": "Payload copied to clipboard!",
    "toast.responseCopied": "Response copied to clipboard!",
    "toast.copyError": "Unable to copy to clipboard",
    "toast.noResponseToCopy": "No response to copy",
    "toast.noHistoryToExport": "No history to export",
    "toast.historyExportedJson": "Exported history as JSON",
    "toast.historyExportedCsv": "Exported history as CSV",
    "toast.invalidJson": "Invalid JSON syntax: {error}",

    // Footer
    "footer.version": "Socketee Client v{version}",
    "footer.license": "MIT License"
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = en;
  }
  if (typeof window !== 'undefined') {
    window.SOCKETEE_LOCALES = window.SOCKETEE_LOCALES || {};
    window.SOCKETEE_LOCALES.en = en;
  }
})();
