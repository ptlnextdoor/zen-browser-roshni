#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { callBridge } from '../clients/client.js';
import { runDoctor } from '../doctor.js';
import { ToolNames } from '../protocol/schema.js';
import { cloneProfile } from '../profiles/clone.js';
import { discoverProfiles } from '../profiles/discovery.js';

export const bridgeToolName = (method: string): string => `zen_${method.replace(/[^a-zA-Z0-9]+/g, '_')}`;

export function createRoshniMcpServer(): McpServer {
  const server = new McpServer({ name: 'zen-agent-bridge', version: '0.1.0' });

  for (const method of ToolNames) {
    server.registerTool(
      bridgeToolName(method),
      {
        description: `Call bridge method ${method}`,
        inputSchema: { params: z.record(z.unknown()).optional() },
      },
      async ({ params }) => jsonToolResult(await callBridge(method, params ?? {})),
    );
  }

  server.registerTool(
    'roshni_profiles_list',
    { description: 'List local Zen/Firefox profiles', inputSchema: {} },
    async () => jsonToolResult({ ok: true, result: { profiles: discoverProfiles() } }),
  );

  server.registerTool(
    'roshni_profiles_clone',
    {
      description: 'Clone a Zen/Firefox profile into a Roshni-managed profile directory',
      inputSchema: {
        sourcePath: z.string().optional(),
        profileId: z.string().optional(),
        targetDir: z.string().optional(),
        includeEncryptedLogins: z.boolean().optional(),
      },
    },
    async ({ sourcePath, profileId, targetDir, includeEncryptedLogins }) => {
      const profile = profileId ? discoverProfiles().find((candidate) => candidate.id === profileId) : undefined;
      const source = sourcePath ?? profile?.path;
      if (!source) return jsonToolResult({ ok: false, error: 'sourcePath or profileId is required' }, true);
      return jsonToolResult({ ok: true, result: cloneProfile({ sourcePath: source, targetDir, includeEncryptedLogins }) });
    },
  );

  server.registerTool('roshni_doctor', { description: 'Check local bridge install health', inputSchema: {} }, async () =>
    jsonToolResult({ ok: true, result: runDoctor() }),
  );

  return server;
}

export async function startStdioMcpServer(): Promise<void> {
  await createRoshniMcpServer().connect(new StdioServerTransport());
}

function jsonToolResult(value: unknown, isError = false) {
  return { isError, content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  startStdioMcpServer().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
