# Socketee

<div align="center">
  <p><strong>A modern, lightweight, and intuitive desktop client for testing and debugging WebSockets.</strong></p>

  <a href="https://snapcraft.io/socketee">
    <img alt="Snapcraft Version" src="https://snapcraft.io/socketee/badge.svg" />
  </a>
  <a href="https://apps.microsoft.com/detail/9pbxzvkrqwwl?hl=es-ES&gl=US" target="_blank">
    <img alt="Get it from Microsoft Store" src="https://img.shields.io/badge/Microsoft_Store-Get_it_from_Microsoft-0078D4?logo=microsoft&logoColor=white" />
  </a>
  <a href="https://www.paypal.com/donate/?hosted_button_id=CDGNY2DVRM3L4" target="_blank">
    <img alt="Donate with PayPal" src="https://www.paypalobjects.com/en_US/i/btn/btn_donate_LG.gif" />
  </a>
</div>

---

## 🚀 Overview

**Socketee** is a cross-platform desktop application built with Electron designed to simplify WebSocket client testing. Whether you are developing real-time APIs, IoT services, or GraphQL subscriptions, Socketee provides all the essential tools to connect, transmit payloads, and inspect server responses in real time.

---

## ✨ Features

- 📑 **Multi-Tab Workspace**: Open and manage multiple simultaneous WebSocket connections independently across customizable tabs.
- 🧪 **Built-in Mock WebSocket Server**: Spin up a local WebSocket test server with a single click to instantly test connectivity, send payloads, and verify message exchange without needing external backend services.
- 🔌 **Sub-Protocol Negotiation**: Seamlessly pass custom sub-protocols (such as `graphql-ws`, `soap`, `mqtt`, or custom tokens) during connection handshake.
- 🔍 **Smart Response Inspector**:
  - **JSON Tree Explorer**: Interactive, expandable visualization for structured JSON responses.
  - **Raw / Text / XML Mode**: Native support for plain text, strings, XML, and non-JSON payloads without parsing errors.
- 🕒 **Message Stream History**: Real-time chronological audit trail of all incoming (📥) and outgoing (📤) messages with timestamps and quick-inspect capabilities.
- 💾 **Session Persistence**: Save and restore individual tabs or your entire workspace configuration so you never lose your testing setup.
- 🛠️ **Payload Helpers**: Built-in JSON beautifier and sample payload generators for rapid prototyping.

---

## 🧪 Built-in Mock WebSocket Test Server

Socketee includes an integrated mock WebSocket server right in the application, allowing you to test client-server connectivity and message transmissions instantly without deploying or configuring an external backend:

1. **Launch Server**: Click the **`WS Server Test`** button in the top navigation bar.
2. **Auto-Configuration**: The server will start on `ws://localhost:8080` (or automatically try subsequent ports like `8081` if busy) and auto-fill the URL for your active tab.
3. **Connect & Test**: Click **Connect** to establish the WebSocket connection.
4. **Message Echo & Validation**: Send any text or JSON payload. The mock server responds immediately with a structured confirmation:
   ```json
   {
     "status": "received",
     "payload": {
       "operation": "ping",
       "timestamp": 1788130450887
     },
     "timestamp": "2026-08-30T19:55:00.000Z"
   }
   ```
5. **Inspect Responses**: Observe real-time message stream history and inspect incoming payloads using the interactive JSON tree explorer.

---

## 📸 Preview

<div align="center">
  <img src="https://dashboard.snapcraft.io/site_media/appmedia/2026/08/Captura_desde_2026-08-30_20-06-07-1788131703.png" alt="Socketee Screenshot" width="650" style="border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.15);" />
</div>

---

## 📦 Installation

### Install via Snap (Linux)

You can install Socketee directly from the Snap Store:

```bash
sudo snap install socketee
```

Or visit the [Snapcraft Store Page](https://snapcraft.io/socketee).

---

## 🛠️ Development & Building from Source

### Prerequisites

- [Node.js](https://nodejs.org/) (v20+ recommended)
- [npm](https://www.npmjs.com/)

### Clone and Run

1. Clone the repository:
   ```bash
   git clone https://github.com/gp2pepe/socketee.git
   cd socketee
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Launch the application in development mode:
   ```bash
   npm start
   ```

### Generate Snap Package

To build the standalone snap package for Linux:

```bash
npm run dist
```

---

## 🔒 Security

Socketee has undergone an automated source and dependency security audit, with hardening applied across its Electron IPC/navigation boundaries, renderer output escaping, WebSocket client/mock server defaults, and dependencies. See [PRIVACY.md](PRIVACY.md) for privacy details.

---

## Development Notes

Socketee was built and designed using **Antigravity**.

---

## 💖 Support the Project

If you find Socketee useful for your projects and workflows, consider supporting its development:

<div align="center">
  <a href="https://www.paypal.com/donate/?hosted_button_id=CDGNY2DVRM3L4" target="_blank">
    <img src="https://www.paypalobjects.com/en_US/i/btn/btn_donate_LG.gif" alt="Donate with PayPal" />
  </a>
</div>

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
