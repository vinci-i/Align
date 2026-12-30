import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createAccount } from './account.mjs';
import { createAlignServer } from './server.mjs';

// stdout belongs to MCP JSON-RPC. Send human-readable messages only to stderr.
let account;
try {
  account = createAccount();
  const server = createAlignServer(account.client);
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    account.client.auth.stopAutoRefresh();
    await server.close();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  process.stdin.once('end', stop);
  await server.connect(new StdioServerTransport());
} catch {
  account?.client.auth.stopAutoRefresh();
  process.stderr.write('Align MCP could not start. Check Node 22.12+, the project settings, and the credential directory. See docs/mcp.md.\n');
  process.exitCode = 1;
}
