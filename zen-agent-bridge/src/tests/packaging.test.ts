import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '../..');

test('extension bundle includes manifest and background script', () => {
  const manifestPath = path.join(root, 'dist/extension/manifest.json');
  const backgroundPath = path.join(root, 'dist/extension/background.js');
  assert.equal(fs.existsSync(manifestPath), true);
  assert.equal(fs.existsSync(backgroundPath), true);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.manifest_version, 2);
  assert.deepEqual(manifest.background.scripts, ['background.js']);
  assert.equal(manifest.permissions.includes('nativeMessaging'), true);
  assert.equal(fs.existsSync(path.join(root, 'dist/package/zen-agent-bridge.xpi')), true);
});

test('native host installer writes executable wrapper manifest', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'zen-agent-home-'));
  const result = spawnSync(process.execPath, [path.join(root, 'dist/native-host/install-manifest.js')], {
    cwd: root,
    env: { ...process.env, HOME: home },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  const manifestPath = path.join(home, 'Library/Application Support/Mozilla/NativeMessagingHosts/dev.roshni.zen_agent_bridge.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.name, 'dev.roshni.zen_agent_bridge');
  assert.equal(Array.isArray(manifest.args), false);
  assert.equal(fs.existsSync(manifest.path), true);
  assert.equal(fs.statSync(manifest.path).mode & 0o111, 0o111);
});
