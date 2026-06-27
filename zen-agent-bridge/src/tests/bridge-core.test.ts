import test from 'node:test';
import assert from 'node:assert/strict';
import { BridgeCore } from '../native-host/bridge-core.js';

test('bridge reports version without attached browser', async () => {
  const bridge = new BridgeCore();
  const response = await bridge.handle({ id: 1, method: 'browser.version', params: {} });
  assert.equal(response.ok, true);
  assert.equal((response as any).result.protocol, 1);
  assert.equal((response as any).result.browserAttached, false);
});

test('bridge forwards page calls to attached browser port', async () => {
  const bridge = new BridgeCore();
  let listener: ((message: any) => void) | undefined;
  bridge.attachBrowser({
    send(message) { queueMicrotask(() => listener?.({ id: (message as any).id, ok: true, result: { echoed: (message as any).method } })); },
    onMessage(cb) { listener = cb; },
  });
  const response = await bridge.handle({ id: 'abc', method: 'tabs.list', params: {} });
  assert.equal(response.ok, true);
  assert.deepEqual((response as any).result, { echoed: 'tabs.list' });
});
