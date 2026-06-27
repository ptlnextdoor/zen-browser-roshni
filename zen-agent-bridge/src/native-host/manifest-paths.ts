import os from 'node:os';
import path from 'node:path';

export const NATIVE_HOST_NAME = 'dev.roshni.zen_agent_bridge';

export type ManifestPathOptions = {
  home?: string;
  platform?: NodeJS.Platform;
  appData?: string;
};

export function nativeManifestPaths(options: ManifestPathOptions = {}): string[] {
  const home = options.home ?? os.homedir();
  const platform = options.platform ?? process.platform;
  const appData = options.appData ?? process.env.APPDATA ?? path.join(home, 'AppData/Roaming');
  const file = `${NATIVE_HOST_NAME}.json`;

  if (platform === 'darwin') {
    return [
      path.join(home, 'Library/Application Support/Mozilla/NativeMessagingHosts', file),
      path.join(home, 'Library/Application Support/zen/NativeMessagingHosts', file),
      path.join(home, 'Library/Application Support/Zen/NativeMessagingHosts', file),
    ];
  }

  if (platform === 'win32') {
    return [path.join(appData, 'Mozilla/NativeMessagingHosts', file), path.join(appData, 'zen/NativeMessagingHosts', file)];
  }

  return [path.join(home, '.mozilla/native-messaging-hosts', file), path.join(home, '.zen/NativeMessagingHosts', file)];
}
