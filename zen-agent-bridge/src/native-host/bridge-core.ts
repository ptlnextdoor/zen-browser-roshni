import { EventEmitter } from 'node:events';
import { BridgeEvent, JsonValue, RpcRequest, RpcResponse, failure, success } from '../protocol/schema.js';

export type BrowserPort = {
  send(message: JsonValue): void;
  onMessage(cb: (message: JsonValue) => void): void;
};

export class BridgeCore {
  private browserPort?: BrowserPort;
  private pending = new Map<string, (value: RpcResponse) => void>();
  private events: BridgeEvent[] = [];
  readonly bus = new EventEmitter();

  attachBrowser(port: BrowserPort): void {
    this.browserPort = port;
    port.onMessage((message) => this.handleBrowserMessage(message));
  }

  async handle(req: RpcRequest): Promise<RpcResponse> {
    if (req.method === 'browser.version') {
      return success(req.id, { bridge: '0.1.0', protocol: 1, browserAttached: Boolean(this.browserPort) });
    }
    if (req.method === 'events.poll') {
      const since = Number(req.params?.since ?? 0);
      return success(req.id, { cursor: this.events.length, events: this.events.slice(since) as unknown as JsonValue });
    }
    if (!this.browserPort) {
      return failure(req.id, 'BROWSER_NOT_ATTACHED', 'Zen extension/native bridge is not connected yet.');
    }
    return this.forwardToBrowser(req);
  }

  private forwardToBrowser(req: RpcRequest): Promise<RpcResponse> {
    const forwardId = String(req.id ?? crypto.randomUUID());
    const message = { ...req, id: forwardId } as unknown as JsonValue;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(forwardId);
        resolve(failure(req.id, 'TIMEOUT', `Timed out waiting for browser method ${req.method}`));
      }, 15_000);
      this.pending.set(forwardId, (response) => {
        clearTimeout(timer);
        resolve({ ...response, id: req.id } as RpcResponse);
      });
      this.browserPort?.send(message);
    });
  }

  private handleBrowserMessage(message: JsonValue): void {
    if (!message || typeof message !== 'object' || Array.isArray(message)) return;
    const record = message as Record<string, JsonValue>;
    if (record.type === 'event') {
      const event = { at: new Date().toISOString(), type: String(record.eventType), payload: record.payload ?? null } as BridgeEvent;
      this.events.push(event);
      this.events = this.events.slice(-1000);
      this.bus.emit('event', event);
      return;
    }
    const id = String(record.id ?? '');
    const resolver = this.pending.get(id);
    if (resolver) {
      this.pending.delete(id);
      resolver(record as unknown as RpcResponse);
    }
  }
}
