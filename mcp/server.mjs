import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { requireUser } from './account.mjs';
import { activities, activityGuide, agentInstructions, thinkingStyles } from './activities.mjs';
import { notebook } from './notebook.mjs';
import { AlignError } from './errors.mjs';

const text = z.string().trim().min(1).max(12000);
const optionalText = z.string().trim().max(12000).default('');
const source = z.enum(['notebook', 'legacy']).default('notebook');
const entryId = z.string().trim().min(1).max(160);
const kind = z.enum(['Draft', 'Notice', 'Reframe']);
const activityId = z.enum(activities.map(activity => activity.id));
const practiceId = z.enum(activities.filter(activity => activity.kinds).map(activity => activity.id));
const consent = z.literal(true).describe('Set true only after the user approves the complete record shown in this conversation.');
const result = value => ({ content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value });
const guard = operation => async (...args) => {
  try { return result(await operation(...args)); }
  catch (error) {
    // Never return raw database, network, filesystem, or auth errors to an agent.
    return { isError: true, content: [{ type: 'text', text: error instanceof AlignError ? error.message : 'Align could not complete this request. Check the local connection and sign in again if needed.' }] };
  }
};

export function createAlignServer(client) {
  const server = new McpServer({ name: 'align', version: '1.0.0' }, { instructions: agentInstructions });
  const journal = notebook(client);
  const register = (name, description, shape, readOnly, handler) => server.registerTool(name, {
    description, inputSchema: z.object(shape).strict(),
    annotations: { readOnlyHint: readOnly, destructiveHint: false, idempotentHint: true, openWorldHint: !['align_list_activities'].includes(name) },
  }, guard(handler));

  register('align_list_activities', 'List Align reflection and practice activities, thinking styles, and coaching instructions. This tool does not read the notebook.', {}, true,
    async () => ({ activities, thinking_styles: thinkingStyles, instructions: agentInstructions }));

  register('align_get_activity', 'Guide an Align activity without saving. Practice requires a requested notebook entry. The connected AI provider receives retrieved text.', {
    activity_id: activityId, entry_id: entryId.optional(), source,
  }, true, async input => {
    if (['reframe', 'noticing'].includes(input.activity_id)) {
      if (input.entry_id) throw new AlignError('Start a new reflection without an entry ID. Read a saved draft with align_get_entry to continue it.');
      return activityGuide(input.activity_id);
    }
    if (!input.entry_id) throw new AlignError('Choose a notebook entry before you start this practice activity.');
    const uid = await requireUser(client);
    const entry = await journal.getEntry(uid, input.source, input.entry_id);
    return activityGuide(input.activity_id, entry, await journal.sessions(uid, entry.id));
  });

  register('align_list_entries', 'Read only notebook records the user requests. The AI provider receives this text. Legacy entries use a separate source.', {
    source, kind: kind.optional(), limit: z.number().int().min(1).max(50).default(20), offset: z.number().int().min(0).max(100000).default(0),
  }, true, async input => journal.listEntries(await requireUser(client), input));

  register('align_get_entry', 'Read one requested entry and its practice history. The AI provider receives this text. This tool does not save changes.', {
    entry_id: entryId, source,
  }, true, async input => {
    const uid = await requireUser(client);
    const entry = await journal.getEntry(uid, input.source, input.entry_id);
    return { entry, sessions: await journal.sessions(uid, entry.id) };
  });

  register('align_save_entry', 'Save user-approved words as a draft, Noticing entry, or reframe. Show every field before approval. Reuse the ID for retries.', {
    id: z.string().uuid().describe('Use save_id from the activity, or the existing draft ID. Reuse this ID for retries.'),
    user_confirmed: consent, kind, original: text,
    draft_activity: z.enum(['thought', 'noticing']).default('thought'),
    pattern_ids: z.array(z.enum(thinkingStyles.map(style => style.id))).max(10).default([]),
    notes: z.record(z.string().max(160), text).refine(notes => Object.keys(notes).length <= 10, 'Use at most ten style notes.').default({}),
    reframe: optionalText, pattern_name: z.string().trim().max(160).default(''), underneath: optionalText,
    familiarity: z.enum(['', 'Something new', 'A familiar pattern']).default(''),
  }, false, async input => journal.saveEntry(await requireUser(client), input));

  register('align_save_practice', 'Append user-approved practice answers to an entry. Show both answers before approval. Completed entries remain unchanged. Reuse the ID for retries.', {
    id: z.string().uuid().describe('Use save_id from the activity. Reuse this ID for retries.'),
    user_confirmed: consent, entry_id: entryId, source, activity_id: practiceId, answer: text, followup: optionalText,
  }, false, async input => journal.savePractice(await requireUser(client), input));

  server.registerResource('thinking-styles', 'align://thinking-styles', {
    description: 'The ten thinking styles and learning examples from Align. This resource contains no journal records.', mimeType: 'application/json',
  }, async uri => ({ contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(thinkingStyles) }] }));

  for (const id of ['reframe', 'noticing']) server.registerPrompt(id, {
    description: `Guide the user through ${id === 'reframe' ? 'a thought reframe' : 'Noticing'}. Ask one question at a time.`,
  }, async () => ({ messages: [{ role: 'user', content: { type: 'text', text: `${agentInstructions}\nUse align_get_activity with activity_id "${id}". Guide me through its questions.` } }] }));
  return server;
}
