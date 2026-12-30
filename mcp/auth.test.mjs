import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, stat, readFile, rm, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { sessionStorage } from './storage.mjs';
import { projectConfig } from './config.mjs';
import { completeLogin, callbackUrl } from './login-callback.mjs';

test('session persistence protects file permissions, project boundaries, and local logout', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'align-auth-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const env = { ALIGN_MCP_CONFIG_DIR: join(directory, 'private') };
  const storage = sessionStorage('https://one.invalid', env);
  await Promise.all([storage.setItem('verifier', 'synthetic-verifier'), storage.setItem('session', 'synthetic-session')]);
  assert.equal(await storage.getItem('verifier'), 'synthetic-verifier');
  assert.equal(await storage.getItem('session'), 'synthetic-session');
  if (process.platform !== 'win32') {
    assert.equal((await stat(env.ALIGN_MCP_CONFIG_DIR)).mode & 0o777, 0o700);
    assert.equal((await stat(join(env.ALIGN_MCP_CONFIG_DIR, 'session.json'))).mode & 0o777, 0o600);
  }
  await assert.rejects(sessionStorage('https://two.invalid', env).getItem('session'), /another Supabase project/);
  await storage.removeItem('verifier');
  assert.equal(await storage.getItem('verifier'), null);
  assert.ok(!(await readFile(join(env.ALIGN_MCP_CONFIG_DIR, 'session.json'), 'utf8')).includes('synthetic-verifier'));
  await storage.clear();
  assert.equal(await storage.getItem('session'), null);
});

test('session persistence refuses symbolic links', { skip: process.platform === 'win32' }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'align-link-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await symlink(directory, join(directory, 'linked'));
  await assert.rejects(sessionStorage('https://one.invalid', { ALIGN_MCP_CONFIG_DIR: join(directory, 'linked') }).getItem('session'), /symbolic link/);
});

test('project settings reject admin keys and insecure nonlocal URLs', () => {
  assert.equal(projectConfig({}).url, 'https://ajvrlotdhduduffeaduq.supabase.co');
  assert.throws(() => projectConfig({ ALIGN_SUPABASE_URL: 'http://example.com' }), /HTTPS/);
  assert.throws(() => projectConfig({ ALIGN_SUPABASE_URL: 'https://name:password@example.com' }), /credentials/);
  assert.throws(() => projectConfig({ ALIGN_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_synthetic' }), /Admin keys/);
  const roleKey = role => `e30.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.synthetic`;
  assert.throws(() => projectConfig({ ALIGN_SUPABASE_PUBLISHABLE_KEY: roleKey('service_role') }), /Admin keys/);
  assert.equal(projectConfig({ ALIGN_SUPABASE_PUBLISHABLE_KEY: roleKey('anon') }).key, roleKey('anon'));
});

test('PKCE callback rejects missing codes, wrong accounts, and expired links', async () => {
  let exchanges = 0;
  let signedOut = false;
  const auth = {
    exchangeCodeForSession: async code => { exchanges++; return { error: code === 'expired' ? { message: 'synthetic-secret' } : null }; },
    getUser: async () => ({ data: { user: { email: 'synthetic@example.test' } } }),
    signOut: async () => { signedOut = true; return { error: null }; },
  };
  assert.equal((await completeLogin({ auth }, '/wrong', 'synthetic@example.test')).status, 404);
  assert.equal((await completeLogin({ auth }, '/callback', 'synthetic@example.test')).status, 400);
  assert.equal((await completeLogin({ auth }, '/callback?code=a&code=b', 'synthetic@example.test')).status, 400);
  assert.equal(exchanges, 0);
  const expired = await completeLogin({ auth }, '/callback?code=expired', 'synthetic@example.test');
  assert.equal(expired.status, 400);
  assert.ok(!expired.text.includes('synthetic-secret'));
  assert.equal((await completeLogin({ auth }, '/callback?code=valid', 'another@example.test')).status, 400);
  assert.equal(signedOut, true);
  const success = await completeLogin({ auth }, `${callbackUrl}?code=valid`, 'SYNTHETIC@example.test');
  assert.equal(success.status, 200);
  assert.match(success.text, /connected/);
});
