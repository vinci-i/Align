import { createClient } from '@supabase/supabase-js';
import { projectConfig } from './config.mjs';
import { sessionStorage } from './storage.mjs';
import { AlignError } from './errors.mjs';

export function createAccount(env = process.env) {
  const config = projectConfig(env);
  const storage = sessionStorage(config.url, env);
  const client = createClient(config.url, config.key, {
    auth: { storage, storageKey: 'align-mcp-auth', flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    global: { fetch: (url, options) => fetch(url, { ...options, signal: options?.signal || AbortSignal.timeout(15000) }) },
  });
  return { client, storage };
}

export async function requireUser(client) {
  const { data, error } = await client.auth.getUser();
  if (error || !data?.user || data.user.is_anonymous) {
    throw new AlignError('Sign in on this computer with npm run mcp:login. Then restart the Align MCP connection.');
  }
  return data.user.id;
}
