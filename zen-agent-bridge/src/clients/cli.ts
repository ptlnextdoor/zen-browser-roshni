#!/usr/bin/env node
import { callBridge } from './client.js';
import { runDoctor } from '../doctor.js';
import { failure, success } from '../protocol/schema.js';
import { cloneProfile } from '../profiles/clone.js';
import { discoverProfiles } from '../profiles/discovery.js';

const [method, rawParams = '{}'] = process.argv.slice(2);
if (!method) {
  console.error('usage: zen-agent-bridge-client <method|profiles.list|profiles.clone|doctor> [json-params]');
  process.exit(2);
}
const params = JSON.parse(rawParams);
const response = await handleCommand(method, params);
console.log(JSON.stringify(response, null, 2));
process.exit(response.ok ? 0 : 1);

async function handleCommand(method: string, params: Record<string, unknown>) {
  if (method === 'profiles.list') return success(undefined, { profiles: discoverProfiles() } as any);
  if (method === 'profiles.clone') {
    const profileId = typeof params.profileId === 'string' ? params.profileId : typeof params.id === 'string' ? params.id : undefined;
    const profile = profileId ? discoverProfiles().find((candidate) => candidate.id === profileId) : undefined;
    const sourcePath = typeof params.sourcePath === 'string' ? params.sourcePath : typeof params.path === 'string' ? params.path : profile?.path;
    if (!sourcePath) return failure(undefined, 'BAD_PARAMS', 'profiles.clone requires sourcePath, path, profileId, or id');
    try {
      return success(
        undefined,
        cloneProfile({
          sourcePath,
          targetDir: typeof params.targetDir === 'string' ? params.targetDir : undefined,
          includeEncryptedLogins: params.includeEncryptedLogins === true,
          allowLocked: params.allowLocked === true,
        }) as any,
      );
    } catch (error) {
      return failure(undefined, 'PROFILE_CLONE_FAILED', error instanceof Error ? error.message : String(error));
    }
  }
  if (method === 'doctor') return success(undefined, runDoctor() as any);
  return callBridge(method, params);
}
