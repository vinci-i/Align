import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, userId, otherUserId, recordId, attemptId, entry, savedEntry, payload } from './test-support.mjs';
import { exercises, patterns } from '../shared/activities.mjs';

test('MCP discovers six tools, two prompts, and shared learning content without an account', async t => {
  const f = await fixture(t, { signedIn: false });
  const tools = (await f.client.listTools()).tools;
  assert.equal(tools.length, 6);
  assert.equal(tools.find(tool => tool.name === 'align_save_entry').annotations.readOnlyHint, false);
  assert.equal(tools.find(tool => tool.name === 'align_get_entry').annotations.readOnlyHint, true);
  assert.deepEqual((await f.client.listPrompts()).prompts.map(prompt => prompt.name).sort(), ['noticing', 'reframe']);
  const prompt = await f.client.getPrompt({ name: 'reframe' });
  assert.match(prompt.messages[0].content.text, /align_get_activity/);
  const catalog = payload(await f.call('align_list_activities'));
  assert.equal(catalog.activities.length, 7);
  assert.deepEqual(catalog.thinking_styles.map(style => style.name), patterns.slice(0, -1).map(style => style.name));
  assert.equal((await f.client.listResources()).resources[0].uri, 'align://thinking-styles');
  assert.equal(JSON.parse((await f.client.readResource({ uri: 'align://thinking-styles' })).contents[0].text).length, 10);
  const guide = payload(await f.call('align_get_activity', { activity_id: 'noticing' }));
  assert.match(guide.save_id, /^[0-9a-f-]{36}$/);
  assert.equal(guide.steps.length, 5);
  assert.equal(f.requests.length, 0);
  assert.equal((await f.call('align_list_entries')).isError, true);
  assert.equal((await f.call('align_save_entry', savedEntry())).isError, true);
  assert.equal(f.requests.length, 0);
});

test('MCP rejects missing consent, unapproved fields, invalid IDs, and invalid text before database access', async t => {
  const f = await fixture(t);
  f.requests.length = 0;
  for (const args of [
    savedEntry({ user_confirmed: false }),
    savedEntry({ user_confirmed: undefined }),
    savedEntry({ user_id: otherUserId }),
    savedEntry({ id: 'invalid' }),
    savedEntry({ original: ' ' }),
    savedEntry({ pattern_ids: ['unknown'] }),
    savedEntry({ reframe: 'a'.repeat(12001) }),
  ]) assert.equal((await f.call('align_save_entry', args)).isError, true);
  assert.equal((await f.call('align_list_entries', { limit: 51 })).isError, true);
  assert.equal(f.requests.length, 0);
});

test('notebook reads apply the authenticated user, bounded pages, kind filters, and legacy source', async t => {
  const f = await fixture(t);
  f.tables.align_entries.push(entry(), entry({ id: attemptId }), entry({ id: otherUserId, user_id: otherUserId }));
  f.tables.align_thoughts.push(entry({ id: 'old-id', kind: undefined }));
  const first = payload(await f.call('align_list_entries', { limit: 1, kind: 'Reframe' }));
  assert.equal(first.entries.length, 1);
  assert.equal(first.next_offset, 1);
  const second = payload(await f.call('align_list_entries', { limit: 1, offset: first.next_offset, kind: 'Reframe' }));
  assert.notEqual(first.entries[0].id, second.entries[0].id);
  assert.equal(second.next_offset, null);
  assert.equal((await f.call('align_get_entry', { entry_id: otherUserId })).isError, true);
  const legacy = payload(await f.call('align_list_entries', { source: 'legacy' }));
  assert.equal(legacy.entries[0].kind, 'Reframe');
  assert.equal(legacy.entries[0].source, 'legacy');
  assert.equal(payload(await f.call('align_list_entries', { source: 'legacy', kind: 'Draft' })).entries.length, 0);
  for (const request of f.requests.filter(request => request.url.pathname.startsWith('/rest/'))) {
    assert.equal(request.url.searchParams.get('user_id'), `eq.${userId}`);
    assert.match(request.headers.get('Authorization'), /^Bearer /);
  }
});

test('approved reflections use canonical fields, preserve IDs, and prevent overwrites and duplicate retries', async t => {
  const f = await fixture(t);
  const input = savedEntry({ notes: { Labelling: 'One action is not my character.' } });
  const saved = payload(await f.call('align_save_entry', input));
  assert.equal(saved.entry.id, recordId);
  assert.equal(saved.entry.pattern_name, 'Labelling');
  assert.equal(saved.already_saved, false);
  assert.equal(f.tables.align_entries[0].user_id, userId);
  assert.equal(payload(await f.call('align_save_entry', input)).already_saved, true);
  assert.equal(f.tables.align_entries.length, 1);
  assert.equal((await f.call('align_save_entry', { ...input, original: 'Changed completed entry' })).isError, true);
  assert.equal(f.requests.filter(request => request.method === 'PATCH').length, 0);
  assert.equal((await f.call('align_save_entry', savedEntry({ id: attemptId, reframe: '' }))).isError, true);
  assert.equal((await f.call('align_save_entry', savedEntry({ id: attemptId, notes: { Unknown: 'A note.' } }))).isError, true);
  assert.equal(f.tables.align_entries.length, 1);
});

test('draft completion uses a conditional update and Noticing stores user words without a thinking label', async t => {
  const f = await fixture(t);
  const draft = savedEntry({ kind: 'Draft', pattern_ids: [], reframe: '', draft_activity: 'noticing' });
  assert.equal(payload(await f.call('align_save_entry', draft)).entry.pattern_id, 'observation');
  const notice = savedEntry({ kind: 'Notice', pattern_ids: [], reframe: '', pattern_name: 'Questions feel like criticism', underneath: 'I felt uncertain.', familiarity: 'A familiar pattern' });
  const completed = payload(await f.call('align_save_entry', notice)).entry;
  assert.equal(completed.kind, 'Notice');
  assert.equal(completed.underneath, 'I felt uncertain.');
  const update = f.requests.find(request => request.method === 'PATCH');
  assert.equal(update.url.searchParams.get('user_id'), `eq.${userId}`);
  assert.equal(update.url.searchParams.get('kind'), 'eq.Draft');
  assert.equal(update.url.searchParams.get('id'), `eq.${recordId}`);
  assert.equal((await f.call('align_save_entry', { ...notice, pattern_name: 'Changed' })).isError, true);
});

test('practice reads the requested entry, validates its kind, and preserves completed entries', async t => {
  const f = await fixture(t);
  f.tables.align_entries.push(entry());
  const original = structuredClone(f.tables.align_entries[0]);
  const guide = payload(await f.call('align_get_activity', { activity_id: 'practice_reframe', entry_id: recordId }));
  assert.equal(guide.choices.length, 4);
  assert.ok(guide.choices.includes('Labelling'));
  assert.equal((await f.call('align_get_activity', { activity_id: 'notice_again', entry_id: recordId })).isError, true);
  assert.equal((await f.call('align_get_activity', { activity_id: 'reframe_thought' })).isError, true);
  const args = { id: attemptId, user_confirmed: true, entry_id: recordId, activity_id: 'practice_reframe', answer: 'Labelling', followup: 'I can begin with a small step.' };
  assert.equal((await f.call('align_save_practice', { ...args, followup: '' })).isError, true);
  assert.equal((await f.call('align_save_practice', { ...args, answer: 'Invented label' })).isError, true);
  const response = payload(await f.call('align_save_practice', args));
  assert.equal(response.session.exercise, exercises[4]);
  assert.equal(f.tables.align_practice_sessions[0].user_id, userId);
  assert.equal(payload(await f.call('align_save_practice', args)).already_saved, true);
  assert.equal((await f.call('align_save_practice', { ...args, followup: 'Different answer' })).isError, true);
  assert.equal(f.tables.align_practice_sessions.length, 1);
  assert.deepEqual(f.tables.align_entries[0], original);
});

test('new pattern practice excludes prior styles and remains safe to retry', async t => {
  const f = await fixture(t);
  f.tables.align_entries.push(entry());
  const args = { id: attemptId, user_confirmed: true, entry_id: recordId, activity_id: 'spot_pattern', answer: 'Labelling' };
  assert.equal((await f.call('align_save_practice', args)).isError, true);
  args.answer = 'All-or-nothing thinking';
  assert.equal(payload(await f.call('align_save_practice', args)).session.exercise, exercises[1]);
  assert.equal(payload(await f.call('align_save_practice', args)).already_saved, true);
  const guide = payload(await f.call('align_get_activity', { activity_id: 'spot_pattern', entry_id: recordId }));
  assert.ok(!guide.choices.includes('Labelling'));
  assert.ok(!guide.choices.includes('All-or-nothing thinking'));
});

test('legacy practice appends to the existing history and drafts cannot receive practice', async t => {
  const f = await fixture(t);
  f.tables.align_thoughts.push(entry({ id: 'legacy-7', kind: undefined }));
  f.tables.align_entries.push(entry({ kind: 'Draft' }));
  const args = { id: attemptId, user_confirmed: true, entry_id: 'legacy-7', source: 'legacy', activity_id: 'reframe_thought', answer: 'I can ask for guidance.' };
  const saved = payload(await f.call('align_save_practice', args));
  assert.equal(saved.session.entry_id, 'legacy-7');
  assert.equal(payload(await f.call('align_get_entry', { entry_id: 'legacy-7', source: 'legacy' })).sessions.length, 1);
  assert.equal((await f.call('align_save_practice', { ...args, entry_id: recordId, source: 'notebook' })).isError, true);
});

test('missing schema and rejected writes return errors without claiming success', async t => {
  const f = await fixture(t);
  f.failTable('align_entries');
  const missing = await f.call('align_list_entries');
  assert.equal(missing.isError, true);
  assert.match(missing.content[0].text, /upgrade/);
  f.failTable(undefined);
  f.failNextWrite('reject');
  assert.equal((await f.call('align_save_entry', savedEntry())).isError, true);
  assert.equal(f.tables.align_entries.length, 0);
});

test('a lost database write response can be retried without another entry', async t => {
  const f = await fixture(t);
  f.failNextWrite('lost_response');
  const first = await f.call('align_save_entry', savedEntry());
  // Supabase can surface a network failure as a result or an exception.
  assert.ok(first.isError || payload(first).already_saved);
  assert.equal(payload(await f.call('align_save_entry', savedEntry())).already_saved, true);
  assert.equal(f.tables.align_entries.length, 1);
});

test('Noticing practice requires both parts of an early-sign plan', async t => {
  const f = await fixture(t);
  f.tables.align_entries.push(entry({ kind: 'Notice', reframe: '', pattern_name: 'I explain myself', pattern_id: 'observation' }));
  const args = { id: attemptId, user_confirmed: true, entry_id: recordId, activity_id: 'plan_response', answer: 'My voice becomes faster.' };
  assert.equal((await f.call('align_save_practice', args)).isError, true);
  args.followup = 'Pause and ask what the question means.';
  assert.equal(payload(await f.call('align_save_practice', args)).session.exercise, exercises[3]);
});
