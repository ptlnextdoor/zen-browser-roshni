import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseProfilesIni, profilesFromIni } from '../profiles/ini.js';
import { cloneProfile } from '../profiles/clone.js';
import { discoverProfiles } from '../profiles/discovery.js';

test('profiles.ini parser tolerates comments, duplicates, install defaults, and malformed lines', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zen-agent-ini-'));
  const iniPath = path.join(root, 'profiles.ini');
  const ini = parseProfilesIni(`
# comment
bad line
[Profile0]
Name = default
IsRelative=1
Path=Profiles/old
Path = Profiles/default-release

[Install123]
Default=Profiles/default-release

[Profile1]
Name=absolute
IsRelative=0
Path=${path.join(root, 'abs-profile')}
`);

  const profiles = profilesFromIni(ini, iniPath);
  assert.equal(ini.warnings.length, 1);
  assert.equal(profiles.length, 2);
  assert.equal(profiles[0].path, path.join(root, 'Profiles/default-release'));
  assert.equal(profiles[0].isDefault, true);
  assert.equal(profiles[1].isRelative, false);
});

test('profile discovery reads platform profile roots and lock indicators', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'zen-agent-home-'));
  const appRoot = path.join(home, 'Library/Application Support/zen');
  const profile = path.join(appRoot, 'Profiles/default');
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(appRoot, 'profiles.ini'), '[Profile0]\nName=main\nIsRelative=1\nPath=Profiles/default\nDefault=1\n');
  fs.writeFileSync(path.join(profile, 'parent.lock'), '');

  const profiles = discoverProfiles({ platform: 'darwin', home });
  assert.equal(profiles.length, 1);
  assert.equal(profiles[0].app, 'zen');
  assert.equal(profiles[0].name, 'main');
  assert.equal(profiles[0].locked, true);
});

test('profile clone copies allowlisted files and skips caches, locks, sqlite sidecars, and encrypted logins by default', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zen-agent-clone-'));
  const source = path.join(root, 'source');
  const target = path.join(root, 'target');
  fs.mkdirSync(path.join(source, 'bookmarkbackups'), { recursive: true });
  fs.mkdirSync(path.join(source, 'cache2'), { recursive: true });
  fs.writeFileSync(path.join(source, 'places.sqlite'), 'places');
  fs.writeFileSync(path.join(source, 'places.sqlite-wal'), 'wal');
  fs.writeFileSync(path.join(source, 'key4.db'), 'encrypted');
  fs.writeFileSync(path.join(source, 'bookmarkbackups/bookmarks.jsonlz4'), 'bookmarks');
  fs.writeFileSync(path.join(source, 'cache2/entry'), 'cache');

  const result = cloneProfile({ sourcePath: source, targetDir: target });
  assert.equal(fs.readFileSync(path.join(target, 'places.sqlite'), 'utf8'), 'places');
  assert.equal(fs.existsSync(path.join(target, 'places.sqlite-wal')), false);
  assert.equal(fs.existsSync(path.join(target, 'key4.db')), false);
  assert.equal(fs.existsSync(path.join(target, 'bookmarkbackups/bookmarks.jsonlz4')), true);
  assert.equal(fs.existsSync(path.join(target, 'cache2/entry')), false);
  assert.equal(result.skipped.includes('key4.db'), true);
});

test('profile clone copies encrypted login stores only when requested', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zen-agent-login-clone-'));
  const source = path.join(root, 'source');
  const target = path.join(root, 'target');
  fs.mkdirSync(source, { recursive: true });
  fs.writeFileSync(path.join(source, 'logins.json'), '{"logins":[]}');
  fs.writeFileSync(path.join(source, 'key4.db'), 'encrypted-key');

  const result = cloneProfile({ sourcePath: source, targetDir: target, includeEncryptedLogins: true });
  assert.equal(fs.existsSync(path.join(target, 'logins.json')), true);
  assert.equal(fs.existsSync(path.join(target, 'key4.db')), true);
  assert.equal(result.includedEncryptedLogins, true);
});

test('profile clone refuses locked profiles unless explicitly allowed', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zen-agent-locked-clone-'));
  const source = path.join(root, 'source');
  fs.mkdirSync(source, { recursive: true });
  fs.writeFileSync(path.join(source, 'parent.lock'), '');
  assert.throws(() => cloneProfile({ sourcePath: source, targetDir: path.join(root, 'target') }), /locked profile/);
});
