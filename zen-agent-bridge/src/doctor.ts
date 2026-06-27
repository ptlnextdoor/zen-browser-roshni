import fs from 'node:fs';
import path from 'node:path';
import { socketPath } from './clients/client.js';
import { nativeManifestPaths } from './native-host/manifest-paths.js';
import { discoverProfiles, DiscoverProfilesOptions } from './profiles/discovery.js';

export type DoctorCheck = {
  name: string;
  ok: boolean;
  message: string;
  details?: unknown;
};

export type DoctorOptions = DiscoverProfilesOptions & {
  projectRoot?: string;
  nodeVersion?: string;
};

export type DoctorReport = {
  ok: boolean;
  checks: DoctorCheck[];
  profiles: ReturnType<typeof discoverProfiles>;
};

export function runDoctor(options: DoctorOptions = {}): DoctorReport {
  const projectRoot = options.projectRoot ?? path.resolve(import.meta.dirname, '..');
  const nodeVersion = options.nodeVersion ?? process.versions.node;
  const manifests = nativeManifestPaths(options);
  const profiles = discoverProfiles(options);
  const checks: DoctorCheck[] = [
    {
      name: 'node',
      ok: Number(nodeVersion.split('.')[0]) >= 20,
      message: `Node ${nodeVersion}; expected >=20`,
    },
    {
      name: 'native-manifest',
      ok: manifests.some((manifest) => fs.existsSync(manifest)),
      message: manifests.some((manifest) => fs.existsSync(manifest)) ? 'Native messaging manifest found' : 'Native messaging manifest not found',
      details: manifests,
    },
    {
      name: 'socket',
      ok: fs.existsSync(socketPath()),
      message: fs.existsSync(socketPath()) ? `Bridge socket found at ${socketPath()}` : `Bridge socket not found at ${socketPath()}`,
    },
    {
      name: 'extension-build',
      ok: fs.existsSync(path.join(projectRoot, 'dist/extension/manifest.json')) && fs.existsSync(path.join(projectRoot, 'dist/extension/background.js')),
      message: 'Extension build files should exist under dist/extension',
    },
    {
      name: 'profiles',
      ok: profiles.length > 0,
      message: profiles.length ? `Found ${profiles.length} Zen/Firefox profile(s)` : 'No Zen/Firefox profiles discovered',
    },
  ];

  return { ok: checks.every((check) => check.ok), checks, profiles };
}
