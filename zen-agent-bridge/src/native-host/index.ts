import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { BridgeCore } from './bridge-core.js';
import { JsonValue, RpcRequestSchema, failure } from '../protocol/schema.js';

const SOCKET_PATH = process.env.ZEN_AGENT_BRIDGE_SOCKET ?? path.join(os.tmpdir(), `zen-agent-bridge-${process.getuid?.() ?? 'user'}.sock`);
const core = new BridgeCore();

function writeNativeMessage(message: JsonValue): void {
  const body = Buffer.from(JSON.stringify(message));
  const header = Buffer.alloc(4);
  header.writeUInt32LE(body.length, 0);
  process.stdout.write(Buffer.concat([header, body]));
}

function startNativeMessaging(): void {
  let buffer = Buffer.alloc(0);
  process.stdin.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 4) {
      const length = buffer.readUInt32LE(0);
      if (buffer.length < 4 + length) return;
      const raw = buffer.subarray(4, 4 + length).toString('utf8');
      buffer = buffer.subarray(4 + length);
      try {
        const msg = JSON.parse(raw) as JsonValue;
        if (msg && typeof msg === 'object' && !Array.isArray(msg) && (msg as Record<string, JsonValue>).hello === 'zen-extension') {
          core.attachBrowser({ send: writeNativeMessage, onMessage: (cb) => nativeBrowserCallbacks.push(cb) });
        }
        nativeBrowserCallbacks.forEach((cb) => cb(msg));
      } catch (error) {
        writeNativeMessage({ ok: false, error: { code: 'BAD_NATIVE_MESSAGE', message: String(error) } });
      }
    }
  });
}
const nativeBrowserCallbacks: Array<(message: JsonValue) => void> = [];

function startSocketServer(): void {
  try { fs.unlinkSync(SOCKET_PATH); } catch {}
  const server = net.createServer((socket) => {
    let pending = '';
    socket.on('data', async (chunk) => {
      pending += chunk.toString('utf8');
      const lines = pending.split('\n');
      pending = lines.pop() ?? '';
      for (const line of lines.filter(Boolean)) {
        let id: string | number | undefined;
        try {
          const request = RpcRequestSchema.parse(JSON.parse(line));
          id = request.id;
          const response = await core.handle(request);
          socket.write(`${JSON.stringify(response)}\n`);
        } catch (error) {
          socket.write(`${JSON.stringify(failure(id, 'BAD_REQUEST', String(error)))}\n`);
        }
      }
    });
  });
  server.listen(SOCKET_PATH, () => {
    fs.chmodSync(SOCKET_PATH, 0o600);
    console.error(`zen-agent-bridge socket ${SOCKET_PATH}`);
  });
}

startNativeMessaging();
startSocketServer();
