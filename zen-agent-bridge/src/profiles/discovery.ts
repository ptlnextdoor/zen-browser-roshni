import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseProfilesIni, profilesFromIni } from './ini.js';

export type BrowserProfile = {
  id: string;
  app: 'zen' | 'firefox';
  name: string;
  section: string;
  path: string;
  rawPath: string;
  profilesIniPath: string;
  isRelative: boolean;
  isDefault: boolean;
  locked: boolean;
  lockIndicators: string[];
};

export type DiscoverProfilesOptions = {
  platform?: NodeJS.Platform;
  home?: string;
  appData?: string;
};

export function profileLockIndicators(profilePath: string): string[] {
  return ['parent.lock', '.parentlock', 'lock']
    .map((name) => path.join(profilePath, name))
    .filter((candidate) => {
      try {
        fs.lstatSync(candidate);
        return true;
      } catch {
        return false;
      }
    });
}

export function profilesIniCandidates(options: DiscoverProfilesOptions = {}): Array<{ app: 'zen' | 'firefox'; path: string }> {
  const platform = options.platform ?? process.platform;
  const home = options.home ?? os.homedir();
  const appData = options.appData ?? process.env.APPDATA ?? path.join(home, 'AppData/Roaming');

  if (platform === 'darwin') {
    return [
      { app: 'zen', path: path.join(home, 'Library/Application Support/zen/profiles.ini') },
      { app: 'zen', path: path.join(home, 'Library/Application Support/Zen/profiles.ini') },
      { app: 'firefox', path: path.join(home, 'Library/Application Support/Firefox/profiles.ini') },
    ];
  }

  if (platform === 'win32') {
    return [
      { app: 'zen', path: path.join(appData, 'zen/profiles.ini') },
      { app: 'zen', path: path.join(appData, 'Zen/profiles.ini') },
      { app: 'firefox', path: path.join(appData, 'Mozilla/Firefox/profiles.ini') },
    ];
  }

  return [
    { app: 'zen', path: path.join(home, '.zen/profiles.ini') },
    { app: 'zen', path: path.join(home, '.var/app/app.zen_browser.zen/.zen/profiles.ini') },
    { app: 'zen', path: path.join(home, '.var/app/io.github.zen_browser.zen/.zen/profiles.ini') },
    { app: 'zen', path: path.join(home, '.var/app/com.zen_browser.Zen/.zen/profiles.ini') },
    { app: 'firefox', path: path.join(home, '.mozilla/firefox/profiles.ini') },
  ];
}

export function discoverProfiles(options: DiscoverProfilesOptions = {}): BrowserProfile[] {
  const platform = options.platform ?? process.platform;
  const seen = new Set<string>();
  const seenIni = new Set<string>();
  const profiles: BrowserProfile[] = [];

  for (const candidate of profilesIniCandidates(options)) {
    if (!fs.existsSync(candidate.path)) continue;
    const iniKey = discoveryKey(fs.realpathSync(candidate.path), platform);
    if (seenIni.has(iniKey)) continue;
    seenIni.add(iniKey);
    const ini = parseProfilesIni(fs.readFileSync(candidate.path, 'utf8'));
    for (const profile of profilesFromIni(ini, candidate.path)) {
      const keyPath = discoveryKey(fs.existsSync(profile.path) ? fs.realpathSync(profile.path) : profile.path, platform);
      const key = `${candidate.app}:${keyPath}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const lockIndicators = profileLockIndicators(profile.path);
      profiles.push({
        id: `${candidate.app}:${profile.section}:${profile.path}`,
        app: candidate.app,
        name: profile.name,
        section: profile.section,
        path: profile.path,
        rawPath: profile.rawPath,
        profilesIniPath: candidate.path,
        isRelative: profile.isRelative,
        isDefault: profile.isDefault,
        locked: lockIndicators.length > 0,
        lockIndicators,
      });
    }
  }

  return profiles;
}

function discoveryKey(value: string, platform: NodeJS.Platform): string {
  return platform === 'darwin' || platform === 'win32' ? value.toLowerCase() : value;
}
