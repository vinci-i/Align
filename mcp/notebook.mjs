import { AlignError, databaseResult } from './errors.mjs';
import { entryFields, validatePractice } from './activities.mjs';

const entryColumns = 'id,created_at,kind,original,pattern_id,pattern_name,reframe,notes,underneath,familiarity';
const legacyColumns = 'id,created_at,original,pattern_id,pattern_name,reframe';
const sessionColumns = 'id,created_at,entry_id,exercise,answer,followup';
const tableFor = source => source === 'legacy' ? 'align_thoughts' : 'align_entries';
const normalize = (row, source) => row && ({ ...row, id: String(row.id), kind: row.kind || 'Reframe', source });
const equalFields = (row, fields) => Object.entries(fields).every(([key, value]) => {
  if (key === 'notes') {
    const notes = row.notes || {};
    return Object.keys(notes).length === Object.keys(value).length && Object.entries(value).every(([name, note]) => notes[name] === note);
  }
  return (row[key] ?? '') === value;
});

export function notebook(client) {
  async function findEntry(uid, source, id) {
    const row = databaseResult(await client.from(tableFor(source)).select(source === 'legacy' ? legacyColumns : entryColumns).eq('user_id', uid).eq('id', id).maybeSingle());
    return normalize(row, source);
  }
  async function getEntry(uid, source, id) {
    const row = await findEntry(uid, source, id);
    if (!row) throw new AlignError('This entry is unavailable in your account. Check its ID and source.');
    return row;
  }
  async function sessions(uid, entryId) {
    const rows = [];
    // Read all attempts for accurate previous-pattern validation, with a bounded response per request.
    for (let offset = 0; ; offset += 500) {
      const page = databaseResult(await client.from('align_practice_sessions').select(sessionColumns).eq('user_id', uid).eq('entry_id', entryId).order('created_at', { ascending: true }).order('id').range(offset, offset + 499));
      rows.push(...page);
      if (page.length < 500) return rows;
      if (rows.length >= 10000) throw new AlignError('This entry has too many practice attempts for this connection. Use the Align notebook.');
    }
  }
  return {
    getEntry, sessions,
    async listEntries(uid, { source, kind, limit, offset }) {
      if (source === 'legacy' && kind && kind !== 'Reframe') return { entries: [], next_offset: null, source };
      let query = client.from(tableFor(source)).select(source === 'legacy' ? legacyColumns : entryColumns).eq('user_id', uid);
      if (kind && source !== 'legacy') query = query.eq('kind', kind);
      const rows = databaseResult(await query.order('created_at', { ascending: false }).order('id').range(offset, offset + limit));
      return { entries: rows.slice(0, limit).map(row => normalize(row, source)), source, next_offset: rows.length > limit ? offset + limit : null };
    },
    async saveEntry(uid, input) {
      const fields = entryFields(input);
      const existing = await findEntry(uid, 'notebook', input.id);
      if (existing && equalFields(existing, fields)) return { entry: existing, already_saved: true };
      if (existing && existing.kind !== 'Draft') throw new AlignError('Completed entries cannot change. Use a new ID for a new entry or save a practice attempt.');
      const table = client.from('align_entries');
      const query = existing ? table.update(fields).eq('user_id', uid).eq('id', input.id).eq('kind', 'Draft') : table.insert({ ...fields, id: input.id, user_id: uid });
      const saved = await query.select(entryColumns).single();
      if (saved.error) {
        // A lost response or a concurrent retry must not create a second record.
        const retry = await findEntry(uid, 'notebook', input.id);
        if (retry && equalFields(retry, fields)) return { entry: retry, already_saved: true };
      }
      return { entry: normalize(databaseResult(saved), 'notebook'), already_saved: false };
    },
    async savePractice(uid, input) {
      const entry = await getEntry(uid, input.source, input.entry_id);
      const previous = await sessions(uid, entry.id);
      const same = previous.find(row => row.id === input.id);
      // Validate repeated requests against the history before the original write.
      const fields = validatePractice(input, entry, previous.filter(row => row.id !== input.id));
      if (same) {
        if (equalFields(same, fields)) return { session: same, already_saved: true };
        throw new AlignError('A practice attempt already uses this ID. Use a new ID for a new attempt.');
      }
      const result = await client.from('align_practice_sessions').insert({ ...fields, id: input.id, entry_id: entry.id, user_id: uid }).select(sessionColumns).single();
      if (result.error) {
        const retry = (await sessions(uid, entry.id)).find(row => row.id === input.id);
        if (retry && equalFields(retry, fields)) return { session: retry, already_saved: true };
      }
      return { session: databaseResult(result), already_saved: false };
    },
  };
}
