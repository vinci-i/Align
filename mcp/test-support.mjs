// Synthetic PostgREST/Auth boundary. This fixture never contacts a Supabase project.
import { createClient } from '@supabase/supabase-js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createAlignServer } from './server.mjs';

export const userId = '11111111-1111-4111-8111-111111111111';
export const otherUserId = '22222222-2222-4222-8222-222222222222';
export const recordId = '33333333-3333-4333-8333-333333333333';
export const attemptId = '44444444-4444-4444-8444-444444444444';

export async function fixture(t, { signedIn = true } = {}) {
  const tables = { align_entries: [], align_thoughts: [], align_practice_sessions: [] };
  const requests = [];
  let failedTable;
  let nextWriteFailure;
  const http = async (input, options = {}) => {
    const url = new URL(input);
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    requests.push({ url, method, body, headers: new Headers(options.headers) });
    const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
    if (url.pathname === '/auth/v1/user') return json({ id: userId, email: 'synthetic@example.test', aud: 'authenticated', role: 'authenticated' });
    const table = url.pathname.split('/').at(-1);
    if (!(table in tables)) throw new Error('Unexpected fixture URL');
    if (table === failedTable) return json({ code: 'PGRST205' }, 404);
    // This fixture simulates ownership. Separate assertions check caller filters and bodies.
    const matches = row => row.user_id === userId && [...url.searchParams].every(([key, value]) => !value.startsWith('eq.') || String(row[key]) === value.slice(3));
    let rows = tables[table].filter(matches);
    const single = new Headers(options.headers).get('Accept')?.includes('vnd.pgrst.object');
    if (method === 'POST') {
      if (nextWriteFailure === 'reject') { nextWriteFailure = undefined; return json({ code: '42501' }, 403); }
      if (body.user_id !== userId) return json({ code: '42501' }, 403);
      if (tables[table].some(row => row.id === body.id)) return json({ code: '23505' }, 409);
      rows = [{ ...body, created_at: '2026-12-30T00:00:00.000Z' }];
      tables[table].push(...rows);
      if (nextWriteFailure === 'lost_response') { nextWriteFailure = undefined; throw new Error('Synthetic lost write response'); }
    } else if (method === 'PATCH') rows.forEach(row => Object.assign(row, body));
    else if (method !== 'GET') throw new Error('Unexpected fixture method');
    if (method === 'GET') {
      const order = url.searchParams.get('order') || '';
      rows.sort((a, b) => {
        for (const item of order.split(',')) {
          const [key, direction] = item.split('.');
          const comparison = String(a[key]).localeCompare(String(b[key]));
          if (comparison) return direction === 'desc' ? -comparison : comparison;
        }
        return 0;
      });
      const offset = Number(url.searchParams.get('offset') || 0);
      rows = rows.slice(offset, offset + Number(url.searchParams.get('limit') || 100000));
    }
    const columns = (url.searchParams.get('select') || '*').split(',');
    const project = row => columns.includes('*') ? row : Object.fromEntries(columns.filter(key => key in row).map(key => [key, row[key]]));
    return single ? (rows.length === 1 ? json(project(rows[0])) : json({ code: 'PGRST116' }, 406)) : json(rows.map(project));
  };
  const supabase = createClient('https://align-fixture.invalid', 'sb_publishable_fixture', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { fetch: http },
  });
  if (signedIn) {
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    // An unsigned fixture string. The fake Auth boundary above returns the synthetic user.
    const token = [encode({ alg: 'HS256', typ: 'JWT' }), encode({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 }), 'synthetic-signature'].join('.');
    const { error } = await supabase.auth.setSession({ access_token: token, refresh_token: 'synthetic-refresh-token' });
    if (error) throw error;
  }
  const server = createAlignServer(supabase);
  const client = new Client({ name: 'align-test', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  t.after(async () => { supabase.auth.stopAutoRefresh(); await client.close(); await server.close(); });
  return {
    client, tables, requests,
    failTable: name => { failedTable = name; },
    failNextWrite: how => { nextWriteFailure = how; },
    call: (name, args = {}) => client.callTool({ name, arguments: args }),
  };
}

export function entry(overrides = {}) {
  return { id: recordId, user_id: userId, created_at: '2026-12-29T00:00:00.000Z', kind: 'Reframe', original: 'I delayed one task. I am lazy.', pattern_id: 'p9', pattern_name: 'Labelling', reframe: 'I can write one sentence.', notes: {}, underneath: '', familiarity: '', ...overrides };
}

export function savedEntry(overrides = {}) {
  return { id: recordId, user_confirmed: true, kind: 'Reframe', original: 'I delayed one task. I am lazy.', pattern_ids: ['p9'], reframe: 'I can write one sentence.', ...overrides };
}

export function payload(response) {
  if (response.isError) throw new Error(response.content[0].text);
  return response.structuredContent;
}
