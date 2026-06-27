import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { RpcRequest, RpcResponse } from '../protocol/schema.js';

export function socketPath(): string {
  return process.env.ZEN_AGENT_BRIDGE_SOCKET ?? path.join(os.tmpdir(), `zen-agent-bridge-${process.getuid?.() ?? 'user'}.sock`);
}

export function callBridge(method: string, params: Record<string, unknown> = {}, timeoutMs = 15_000): Promise<RpcResponse> {
  const request: RpcRequest = { id: Date.now(), method, params: params as any };
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(socketPath());
    const timer = setTimeout(() => { socket.destroy(); reject(new Error(`Timed out calling ${method}`)); }, timeoutMs);
    let data = '';
    socket.on('connect', () => socket.write(`${JSON.stringify(request)}\n`));
    socket.on('data', (chunk) => {
      data += chunk.toString('utf8');
      const line = data.split('\n')[0];
      if (!line) return;
      clearTimeout(timer);
      socket.end();
      resolve(JSON.parse(line) as RpcResponse);
    });
    socket.on('error', (error) => { clearTimeout(timer); reject(error); });
  });
}
