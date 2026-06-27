import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { profileLockIndicators } from './discovery.js';

const PROFILE_FILES = new Set([
  'addonStartup.json.lz4',
  'cert9.db',
  'compatibility.ini',
  'containers.json',
  'content-prefs.sqlite',
  'cookies.sqlite',
  'extension-preferences.json',
  'extensions.json',
  'favicons.sqlite',
  'formhistory.sqlite',
  'handlers.json',
  'mimeTypes.rdf',
  'permissions.sqlite',
  'pkcs11.txt',
  'places.sqlite',
  'prefs.js',
  'search.json.mozlz4',
  'sessionCheckpoints.json',
  'sessionstore.jsonlz4',
  'times.json',
  'user.js',
  'webappsstore.sqlite',
]);

const ENCRYPTED_LOGIN_FILES = new Set(['key3.db', 'key4.db', 'logins.json', 'signons.sqlite']);
const PROFILE_DIRS = ['bookmarkbackups', 'browser-extension-data', 'chrome', 'extensions', 'storage/default'];
const EXCLUDED_NAMES = new Set([
  '.parentlock',
  '.startup-incomplete',
  'cache',
  'cache2',
  'crashes',
  'datareporting',
  'healthreport',
  'jumpListCache',
  'lock',
  'minidumps',
  'OfflineCache',
  'parent.lock',
  'safebrowsing',
  'saved-telemetry-pings',
  'shader-cache',
  'startupCache',
  'temp',
  'thumbnails',
  'tmp',
]);

export type CloneProfileOptions = {
  sourcePath: string;
  targetDir?: string;
  targetRoot?: string;
  name?: string;
  includeEncryptedLogins?: boolean;
  allowLocked?: boolean;
};

export type CloneProfileResult = {
  sourcePath: string;
  targetPath: string;
  copied: string[];
  skipped: string[];
  lockIndicators: string[];
  includedEncryptedLogins: boolean;
};

export function defaultManagedProfileRoot(): string {
  return path.join(os.homedir(), '.roshni/zen-agent-bridge/profiles');
}

export function cloneProfile(options: CloneProfileOptions): CloneProfileResult {
  const sourcePath = path.resolve(options.sourcePath);
  const lockIndicators = profileLockIndicators(sourcePath);
  if (lockIndicators.length && !options.allowLocked) {
    throw new Error(`Refusing to clone locked profile: ${lockIndicators.join(', ')}`);
  }

  const targetPath = path.resolve(options.targetDir ?? path.join(options.targetRoot ?? defaultManagedProfileRoot(), profileCloneName(sourcePath, options.name)));
  if (targetPath === sourcePath || targetPath.startsWith(`${sourcePath}${path.sep}`)) {
    throw new Error('Refusing to clone a profile into itself');
  }
  if (fs.existsSync(targetPath) && fs.readdirSync(targetPath).length > 0) {
    throw new Error(`Target profile directory is not empty: ${targetPath}`);
  }

  fs.mkdirSync(targetPath, { recursive: true });
  const copied: string[] = [];
  const skipped: string[] = [];
  const copyFile = (relative: string) => {
    const source = path.join(sourcePath, relative);
    const target = path.join(targetPath, relative);
    if (!fs.existsSync(source)) return;
    if (isExcluded(relative)) {
      skipped.push(relative);
      return;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
    copied.push(relative);
  };

  for (const file of PROFILE_FILES) copyFile(file);
  for (const file of ENCRYPTED_LOGIN_FILES) {
    if (options.includeEncryptedLogins) copyFile(file);
    else if (fs.existsSync(path.join(sourcePath, file))) skipped.push(file);
  }

  for (const dir of PROFILE_DIRS) {
    const source = path.join(sourcePath, dir);
    if (!fs.existsSync(source)) continue;
    fs.cpSync(source, path.join(targetPath, dir), {
      recursive: true,
      filter: (from) => {
        const relative = path.relative(sourcePath, from);
        const keep = !isExcluded(relative);
        if (!keep) skipped.push(relative);
        return keep;
      },
    });
    copied.push(dir);
  }

  const metadata = {
    sourcePath,
    clonedAt: new Date().toISOString(),
    includedEncryptedLogins: Boolean(options.includeEncryptedLogins),
    credentialNote: options.includeEncryptedLogins
      ? 'Encrypted Firefox/Zen login stores were copied as files only; plaintext passwords were not extracted.'
      : 'Encrypted Firefox/Zen login stores were not copied.',
  };
  fs.writeFileSync(path.join(targetPath, 'roshni-profile-clone.json'), `${JSON.stringify(metadata, null, 2)}\n`);
  copied.push('roshni-profile-clone.json');

  return {
    sourcePath,
    targetPath,
    copied: copied.sort(),
    skipped: [...new Set(skipped)].sort(),
    lockIndicators,
    includedEncryptedLogins: Boolean(options.includeEncryptedLogins),
  };
}

function profileCloneName(sourcePath: string, name?: string): string {
  const base = (name || path.basename(sourcePath) || 'profile').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `${base || 'profile'}-${stamp}`;
}

function isExcluded(relativePath: string): boolean {
  const parts = relativePath.split(path.sep).filter(Boolean);
  const name = parts.at(-1) ?? '';
  return parts.some((part) => EXCLUDED_NAMES.has(part)) || /(?:-wal|-shm|-journal)$/i.test(name);
}
