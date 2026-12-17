(() => {
  "use strict";

  const es = {
    // App Brand & Header
    "app.title": "Socketee",
    "app.subtitle": "Cliente e Inspector WebSocket",
    "header.mockServerDropdown": "Servidor de pruebas WS",
    "header.mockServerActive": "Servidor WS ({port}) • {count} cliente{s}",
    "header.saveAllTabs": "💾 Guardar pestañas",
    "header.saveAllTabsTitle": "Guardar estado y configuraciones de todas las pestañas (Ctrl+S)",
    "header.themeToggleTitle": "Alternar tema Claro / Oscuro",
    "header.themeLight": "Claro",
    "header.themeDark": "Oscuro",
    "header.about": "Acerca de",
    "header.survey": "Encuesta",

    // Mock WebSocket Server
    "mockServer.title": "Configuración del Servidor Mock",
    "mockServer.portLabel": "Puerto",
    "mockServer.modeLabel": "Modo de Respuesta",
    "mockServer.modeEnvelope": "Sobre ({status, payload})",
    "mockServer.modeEcho": "Eco directo (Raw Echo)",
    "mockServer.modeBroadcast": "Difusión (Todos los clientes)",
    "mockServer.clientsZero": "0 clientes",
    "mockServer.clientsConnected": "{count} conectados",
    "mockServer.btnStart": "Iniciar",
    "mockServer.btnStop": "Detener",

    // Tabs Navigation & Controls
    "tabs.newTab": "+ Nueva pestaña",
    "tabs.newTabTitle": "Añadir nueva pestaña (Ctrl+T)",
    "tabs.closeTabTitle": "Cerrar pestaña (Ctrl+W)",
    "tabs.defaultTabName": "Pestaña {n}",
    "tabs.copySuffix": "{name} (Copia)",
    "tabs.renameTitle": "Renombrar pestaña",
    "tabs.duplicateTitle": "Duplicar pestaña actual",
    "tabs.saveTab": "💾 Guardar pestaña",
    "tabs.saveTabTitle": "Guardar pestaña actual",
    "tabs.namePlaceholder": "Nombre de pestaña",

    // Connection Section
    "connection.urlLabel": "URL de WebSocket",
    "connection.urlPlaceholder": "ws://localhost:8080/websocket o wss://echo.example.com",
    "connection.protocolLabel": "Subprotocolo",
    "connection.optLabel": "(opc)",
    "connection.protocolPlaceholder": "ej. graphql-ws",
    "connection.btnConnect": "Conectar",
    "connection.btnDisconnect": "Desconectar",
    "connection.btnConnecting": "Conectando...",
    "connection.hintDefault": "Ingresa la URL del WebSocket y haz clic en Conectar.",
    "connection.advancedOptions": "Opciones avanzadas",

    // Advanced Options
    "advanced.customHeadersLabel": "Cabeceras HTTP Personalizadas",
    "advanced.customHeadersHelp": "(Clave: Valor por línea o formato JSON)",
    "advanced.customHeadersPlaceholder": "Authorization: Bearer <token>\nX-Custom-Header: valor",
    "advanced.pingIntervalLabel": "Intervalo de Ping (Heartbeat)",
    "advanced.pingDisabled": "Deshabilitado",
    "advanced.ping5s": "Cada 5 segundos (Prueba rápida)",
    "advanced.ping15s": "Cada 15 segundos",
    "advanced.ping30s": "Cada 30 segundos",
    "advanced.ping60s": "Cada 60 segundos",
    "advanced.autoReconnect": "Reconectar automáticamente al desconectarse",

    // Message Payload Section
    "payload.title": "Carga útil del mensaje",
    "payload.badgeJson": "JSON",
    "payload.badgePlainText": "Texto plano",
    "payload.colorOn": "🎨 Color: ACT",
    "payload.colorOff": "🎨 Color: DES",
    "payload.colorTitle": "Alternar resaltado de sintaxis",
    "payload.btnCopy": "Copiar",
    "payload.copyTitle": "Copiar carga útil al portapapeles",
    "payload.btnBeautify": "Embellecer JSON",
    "payload.beautifyTitle": "Formatear JSON",
    "payload.btnSample": "Ejemplo",
    "payload.sampleTitle": "Insertar muestra JSON",
    "payload.placeholder": "Mensaje para enviar (JSON, XML o texto plano) - Presiona Ctrl+Enter para enviar",
    "payload.shortcutHint": "Atajo: <kbd>Ctrl</kbd>+<kbd>Enter</kbd> para enviar • <kbd>Tab</kbd> para indentar",
    "payload.btnSend": "Enviar mensaje",

    // Server Response Section
    "response.title": "Respuesta del Servidor",
    "response.viewLabel": "Vista:",
    "response.modeAuto": "Auto",
    "response.modeJson": "Árbol JSON",
    "response.modeRaw": "Texto / XML",
    "response.btnCopy": "Copiar",
    "response.copyTitle": "Copiar respuesta al portapapeles",
    "response.btnClear": "Limpiar",
    "response.clearTitle": "Limpiar respuesta",
    "response.empty": "Aún no se han recibido mensajes en esta pestaña.",
    "response.binaryBadge": "BINARIO ({size} bytes)",

    // Message Stream History Section
    "history.title": "Historial de Mensajes",
    "history.countBadgeZero": "0 elementos",
    "history.countBadge": "{count} elemento{s}",
    "history.countFiltered": "{filtered} de {total}",
    "history.filterAll": "Todos",
    "history.filterRecv": "RECIBIDO",
    "history.filterSent": "ENVIADO",
    "history.btnExport": "Exportar",
    "history.exportJson": "Exportar como JSON",
    "history.exportCsv": "Exportar como CSV",
    "history.btnClear": "Limpiar",
    "history.clearTitle": "Limpiar historial de mensajes",
    "history.searchPlaceholder": "Filtrar mensajes en tiempo real...",
    "history.empty": "Sin transacciones recientes.",
    "history.noMatches": "No se encontraron transacciones coincidentes.",
    "history.inspectTitle": "Clic para inspeccionar el mensaje",

    // Connection Statuses
    "status.notConnected": "No conectado",
    "status.connected": "Conectado",
    "status.connecting": "Conectando...",
    "status.error": "Error",
    "status.connectedMessage": "Conectado al servidor WebSocket",
    "status.connectionError": "Error de conexión",
    "status.disconnected": "Desconectado",
    "status.reconnecting": "Desconectado{reason}. Reconectando en 3s...",
    "status.urlFormatIncorrect": "Formato de URL incorrecto",

    // Toasts & Alerts
    "toast.savingTabs": "Guardando pestañas...",
    "toast.tabsSaved": "¡Pestañas guardadas correctamente!",
    "toast.tabsSaveError": "Error al guardar pestañas",
    "toast.tabDuplicated": "Duplicado como \"{name}\"",
    "toast.payloadCopied": "¡Carga útil copiada al portapapeles!",
    "toast.responseCopied": "¡Respuesta copiada al portapapeles!",
    "toast.copyError": "No se pudo copiar al portapapeles",
    "toast.noResponseToCopy": "No hay respuesta para copiar",
    "toast.noHistoryToExport": "No hay historial para exportar",
    "toast.historyExportedJson": "Historial exportado como JSON",
    "toast.historyExportedCsv": "Historial exportado como CSV",
    "toast.invalidJson": "Sintaxis JSON inválida: {error}",

    // Footer
    "footer.version": "Socketee Cliente v{version}",
    "footer.license": "Licencia MIT"
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = es;
  }
  if (typeof window !== 'undefined') {
    window.SOCKETEE_LOCALES = window.SOCKETEE_LOCALES || {};
    window.SOCKETEE_LOCALES.es = es;
  }
})();
