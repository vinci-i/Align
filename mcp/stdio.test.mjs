import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

test('a personal agent can initialize the actual stdio process and discover Align', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'align-stdio-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const client = new Client({ name: 'personal-agent-fixture', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath, args: [fileURLToPath(new URL('./index.mjs', import.meta.url))], stderr: 'pipe',
    env: { ...process.env, ALIGN_SUPABASE_URL: 'https://align-fixture.invalid', ALIGN_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture', ALIGN_MCP_CONFIG_DIR: directory },
  });
  let stderr = '';
  transport.stderr?.on('data', chunk => { stderr += chunk.toString(); });
  t.after(async () => { await client.close(); });
  await client.connect(transport);
  assert.equal(client.getServerVersion().name, 'align');
  assert.equal((await client.listTools()).tools.length, 6);
  const catalog = await client.callTool({ name: 'align_list_activities', arguments: {} });
  assert.equal(catalog.structuredContent.activities.length, 7);
  const unauthenticated = await client.callTool({ name: 'align_list_entries', arguments: {} });
  assert.equal(unauthenticated.isError, true);
  assert.match(unauthenticated.content[0].text, /mcp:login/);
  assert.equal(stderr, '');
});
