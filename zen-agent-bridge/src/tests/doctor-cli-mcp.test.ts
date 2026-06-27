import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { runDoctor } from '../doctor.js';
import { bridgeToolName } from '../mcp/server.js';
import { profilesIniCandidates } from '../profiles/discovery.js';

const root = path.resolve(import.meta.dirname, '../..');

test('doctor reports checks and discovered profiles from fixture home', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'zen-agent-doctor-home-'));
  const appRoot = path.join(home, 'Library/Application Support/zen');
  fs.mkdirSync(path.join(appRoot, 'Profiles/main'), { recursive: true });
  fs.writeFileSync(path.join(appRoot, 'profiles.ini'), '[Profile0]\nName=main\nIsRelative=1\nPath=Profiles/main\n');
  fs.mkdirSync(path.join(home, 'Library/Application Support/Mozilla/NativeMessagingHosts'), { recursive: true });
  fs.writeFileSync(path.join(home, 'Library/Application Support/Mozilla/NativeMessagingHosts/dev.roshni.zen_agent_bridge.json'), '{}');

  const report = runDoctor({ platform: 'darwin', home, projectRoot: root, nodeVersion: '20.0.0' });
  assert.equal(report.profiles.length, 1);
  assert.equal(report.checks.find((check) => check.name === 'node')?.ok, true);
  assert.equal(report.checks.find((check) => check.name === 'native-manifest')?.ok, true);
});

test('CLI supports profiles.list without calling bridge socket', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'zen-agent-cli-home-'));
  const appRoot = path.dirname(profilesIniCandidates({ home }).find((candidate) => candidate.app === 'zen')!.path);
  fs.mkdirSync(path.join(appRoot, 'Profiles/main'), { recursive: true });
  fs.writeFileSync(path.join(appRoot, 'profiles.ini'), '[Profile0]\nName=main\nIsRelative=1\nPath=Profiles/main\n');

  const result = spawnSync(process.execPath, [path.join(root, 'dist/clients/cli.js'), 'profiles.list'], {
    cwd: root,
    env: { ...process.env, HOME: home },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  const response = JSON.parse(result.stdout);
  assert.equal(response.ok, true);
  assert.equal(response.result.profiles.length, 1);
});

test('MCP server exposes bridge and profile tools', async () => {
  assert.equal(bridgeToolName('browser.version'), 'zen_browser_version');
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(root, 'dist/mcp/server.js')],
    cwd: root,
    stderr: 'pipe',
  });
  const client = new Client({ name: 'zen-agent-test', version: '0.1.0' });
  await client.connect(transport);
  try {
    const tools = await client.listTools();
    const names = tools.tools.map((tool) => tool.name);
    assert.equal(names.includes('zen_browser_version'), true);
    assert.equal(names.includes('roshni_profiles_list'), true);
    assert.equal(names.includes('roshni_profiles_clone'), true);
  } finally {
    await client.close();
  }
});
