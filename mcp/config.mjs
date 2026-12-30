// Public project settings only. Never use an admin key for a personal agent.
export function projectConfig(env = process.env) {
  const url = env.ALIGN_SUPABASE_URL || 'https://ajvrlotdhduduffeaduq.supabase.co';
  const key = env.ALIGN_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_2JX_KeG19ipMQcEfBeYIUQ_n5H9KT0y';
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' && !(['localhost', '127.0.0.1'].includes(parsed.hostname) && parsed.protocol === 'http:')) {
    throw new Error('Use an HTTPS Supabase URL. HTTP is available only for local development.');
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== '/') {
    throw new Error('Use the Supabase project origin without credentials, a path, or a query.');
  }
  let role;
  try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role; } catch { /* New publishable keys are not JWTs. */ }
  if (!(key.startsWith('sb_publishable_') || role === 'anon')) {
    throw new Error('Use a Supabase publishable key or legacy anon key. Admin keys are not supported.');
  }
  return { url: parsed.origin, key };
}
