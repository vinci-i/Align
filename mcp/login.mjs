import { createServer } from 'node:http';
import { createInterface } from 'node:readline/promises';
import { stdin, stderr } from 'node:process';
import { createAccount } from './account.mjs';

import { callbackUrl, completeLogin } from './login-callback.mjs';
import { projectConfig } from './config.mjs';
import { sessionStorage } from './storage.mjs';

async function login() {
  if (process.argv[2] === '--logout') {
    // Do not load or refresh a session just to remove local credentials.
    await sessionStorage(projectConfig().url).clear();
    stderr.write('Local Align credentials removed. Stop all Align MCP processes to disconnect them.\n');
    return;
  }
  if (process.argv[2]) throw new Error('Run npm run mcp:login without arguments, or use -- --logout.');
  const terminal = createInterface({ input: stdin, output: stderr });
  let email;
  try { email = (await terminal.question('Align account email: ')).trim(); }
  finally { terminal.close(); }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address.');
  const { client } = createAccount();
  let finish;
  const finished = new Promise(resolve => { finish = resolve; });
  let exchanging = false;
  const http = createServer(async (request, response) => {
    response.setHeader('Content-Type', 'text/plain; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Referrer-Policy', 'no-referrer');
    if (request.method !== 'GET' || request.headers.host !== '127.0.0.1:53682' || exchanging) {
      response.writeHead(400).end('Invalid sign-in request.');
      return;
    }
    exchanging = true;
    try {
      const result = await completeLogin(client, request.url, email);
      response.writeHead(result.status).end(result.text);
      if (result.status === 200) finish(true);
    } catch { response.writeHead(500).end('Sign-in failed. Request a new link in your terminal.'); }
    finally { exchanging = false; }
  });
  http.requestTimeout = 10000;
  let timer;
  try {
    await new Promise((resolve, reject) => { http.once('error', reject); http.listen(53682, '127.0.0.1', resolve); });
    const { error } = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: callbackUrl } });
    if (error) throw new Error('Align could not send the sign-in email. Check the account and Supabase email configuration.');
    stderr.write('Open the email link on this computer within five minutes.\nThe Supabase project must allow http://127.0.0.1:53682/callback as a redirect.\n');
    timer = setTimeout(() => finish(false), 5 * 60 * 1000);
    if (!await finished) throw new Error('Sign-in timed out. Request a new link with npm run mcp:login.');
    stderr.write('Align connected. Start your personal agent with the MCP configuration in docs/mcp.md.\n');
  } finally {
    clearTimeout(timer);
    http.closeAllConnections();
    await new Promise(resolve => http.close(resolve));
    client.auth.stopAutoRefresh();
  }
}

login().catch(() => {
  // Auth responses and URLs can contain credentials. Keep them out of terminal logs.
  stderr.write('Could not connect Align. Check the email, the callback redirect, and port 53682. See docs/mcp.md.\n');
  process.exitCode = 1;
});
