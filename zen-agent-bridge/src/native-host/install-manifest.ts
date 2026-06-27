import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const manifestDirs = [
  path.join(os.homedir(), 'Library/Application Support/Mozilla/NativeMessagingHosts'),
  path.join(os.homedir(), 'Library/Application Support/zen/NativeMessagingHosts'),
  path.join(os.homedir(), 'Library/Application Support/Zen/NativeMessagingHosts'),
];
const binDir = path.join(os.homedir(), '.local/bin');
const wrapperPath = path.join(binDir, 'zen-agent-bridge-native-host');
const hostPath = path.resolve(process.argv[2] ?? path.join(process.cwd(), 'dist/native-host/index.js'));

fs.mkdirSync(binDir, { recursive: true });
fs.writeFileSync(wrapperPath, `#!/usr/bin/env bash\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(hostPath)}\n`);
fs.chmodSync(wrapperPath, 0o755);

const manifest = {
  name: 'dev.roshni.zen_agent_bridge',
  description: 'Roshni Zen Agent Bridge native host',
  path: wrapperPath,
  type: 'stdio',
  allowed_extensions: ['zen-agent-bridge@roshni.dev'],
};

console.log(`Installed native host wrapper: ${wrapperPath}`);
for (const manifestDir of manifestDirs) {
  fs.mkdirSync(manifestDir, { recursive: true });
  const manifestPath = path.join(manifestDir, 'dev.roshni.zen_agent_bridge.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`Installed native messaging manifest: ${manifestPath}`);
}
