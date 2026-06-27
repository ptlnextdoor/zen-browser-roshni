import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const srcManifest = path.resolve('src/extension/manifest.json');
const destDir = path.resolve('dist/extension');
const packageDir = path.resolve('dist/package');
const xpiPath = path.join(packageDir, 'zen-agent-bridge.xpi');

fs.mkdirSync(destDir, { recursive: true });
fs.mkdirSync(packageDir, { recursive: true });
fs.copyFileSync(srcManifest, path.join(destDir, 'manifest.json'));
try { fs.unlinkSync(path.join(destDir, 'build-extension.js')); } catch {}
try { fs.unlinkSync(xpiPath); } catch {}

const zip = spawnSync('zip', ['-qr', xpiPath, 'manifest.json', 'background.js'], { cwd: destDir, encoding: 'utf8' });
if (zip.status !== 0) {
  throw new Error(`zip failed: ${zip.stderr || zip.stdout}`);
}
console.log(`Built extension bundle in ${destDir}`);
console.log(`Built XPI package ${xpiPath}`);
