"use strict";
const WebSocket = require('ws');

// Helper to parse custom headers from string or object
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

// Helper to format CSV row
function formatCsvHistory(history) {
  const headers = ['Index', 'Direction', 'Timestamp', 'IsBinary', 'Payload'];
  const rows = history.map((item, idx) => {
    const dir = item.type === 'in' ? 'RECV' : 'SENT';
    const time = item.timestamp || '';
    const isBin = item.isBinary ? 'true' : 'false';
    const payload = (item.data || '').replace(/"/g, '""');
    return `"${idx + 1}","${dir}","${time}","${isBin}","${payload}"`;
  });
  return [headers.map(h => `"${h}"`).join(','), ...rows].join('\r\n');
}

console.log('Running Socketee Comprehensive Feature Tests...\n');

// 1. Header parsing tests
console.log('1. Testing Header Parsing...');
const test1 = parseHeaders('Authorization: Bearer my-token-123\nX-Custom: sample');
if (test1['Authorization'] !== 'Bearer my-token-123' || test1['X-Custom'] !== 'sample') {
  console.error('FAIL: Multi-line header parsing failed');
  process.exit(1);
}

const test2 = parseHeaders('{"Authorization": "Bearer json-token", "X-Key": "val"}');
if (test2['Authorization'] !== 'Bearer json-token' || test2['X-Key'] !== 'val') {
  console.error('FAIL: JSON header parsing failed');
  process.exit(1);
}
console.log('   ✔ Header parsing passed');

// 2. History Filter & Search Tests
console.log('2. Testing History Filtering & CSV Export...');
const mockHistory = [
  { type: 'out', data: '{"action":"login"}', timestamp: '12:00:00', isBinary: false },
  { type: 'in', data: '{"status":"ok","token":"abc"}', timestamp: '12:00:01', isBinary: false },
  { type: 'in', data: 'deadbeef', timestamp: '12:00:02', isBinary: true, binarySize: 4 }
];

const inItems = mockHistory.filter(i => i.type === 'in');
if (inItems.length !== 2) {
  console.error('FAIL: Filter RECV failed');
  process.exit(1);
}

const searched = mockHistory.filter(i => i.data.includes('token'));
if (searched.length !== 1 || searched[0].type !== 'in') {
  console.error('FAIL: Search filter failed');
  process.exit(1);
}

const csvOutput = formatCsvHistory(mockHistory);
if (!csvOutput.includes('"RECV"') || !csvOutput.includes('"SENT"') || !csvOutput.includes('deadbeef')) {
  console.error('FAIL: CSV formatting failed');
  process.exit(1);
}
console.log('   ✔ History filtering and CSV export passed');

// 3. Testing Mock Server Modes: Envelope, Raw Echo, and Broadcast
console.log('3. Testing Mock Server Modes (Envelope, Echo, Broadcast)...');
const MOCK_PORT = 9989;

function runMockServerTest() {
  let serverMode = 'envelope';
  const clients = new Set();

  const wss = new WebSocket.Server({ port: MOCK_PORT }, () => {
    wss.on('connection', (ws) => {
      clients.add(ws);

      ws.on('message', (message, isBinary) => {
        if (serverMode === 'echo') {
          ws.send(message, { binary: isBinary });
        } else if (serverMode === 'broadcast') {
          for (const client of clients) {
            if (client.readyState === WebSocket.OPEN) {
              client.send(message, { binary: isBinary });
            }
          }
        } else {
          // Envelope
          const raw = message.toString();
          let parsed;
          try { parsed = JSON.parse(raw); } catch (e) { parsed = raw; }
          ws.send(JSON.stringify({ status: "received", payload: parsed }));
        }
      });

      ws.on('close', () => {
        clients.delete(ws);
      });
    });

    // Test 3a: Envelope mode
    const client1 = new WebSocket(`ws://localhost:${MOCK_PORT}`, {
      headers: { 'Authorization': 'Bearer test' }
    });

    client1.on('open', () => {
      client1.send('{"ping":true}');
    });

    client1.once('message', (data) => {
      const res = JSON.parse(data.toString());
      if (res.status !== 'received' || !res.payload || res.payload.ping !== true) {
        console.error('FAIL: Mock envelope mode failed');
        process.exit(1);
      }
      console.log('   ✔ Mock Server Envelope mode passed');

      // Test 3b: Echo mode
      serverMode = 'echo';
      client1.send('RAW_ECHO_TEST_STRING');
      client1.once('message', (echoData) => {
        if (echoData.toString() !== 'RAW_ECHO_TEST_STRING') {
          console.error('FAIL: Mock Echo mode failed');
          process.exit(1);
        }
        console.log('   ✔ Mock Server Raw Echo mode passed');

        // Test 3c: Broadcast mode
        serverMode = 'broadcast';
        const client2 = new WebSocket(`ws://localhost:${MOCK_PORT}`);

        client2.on('open', () => {
          client1.send('BROADCAST_HELLO');
        });

        let receivedByClient2 = false;
        client2.once('message', (bcastData) => {
          if (bcastData.toString() === 'BROADCAST_HELLO') {
            receivedByClient2 = true;
          }
        });

        client1.once('message', (bcastData1) => {
          setTimeout(() => {
            if (!receivedByClient2) {
              console.error('FAIL: Broadcast message not received by second client');
              process.exit(1);
            }
            console.log('   ✔ Mock Server Broadcast mode passed');

            // Cleanup
            client1.close();
            client2.close();
            wss.close(() => {
              console.log('\n======================================');
              console.log('🎉 ALL SOCKETEE TESTS PASSED SUCCESSFULLY!');
              console.log('======================================\n');
              process.exit(0);
            });
          }, 100);
        });
      });
    });
  });
}

runMockServerTest();
