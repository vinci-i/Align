export class AlignError extends Error {}

export function databaseResult(result) {
  if (result.error) {
    if (['42P01', 'PGRST205', '42703', 'PGRST204'].includes(result.error.code)) {
      throw new AlignError('The Align notebook upgrade is incomplete. Ask the project owner to apply journal.sql. Do not apply it twice.');
    }
    throw new AlignError('Align could not read or save this record. Check your connection and account permissions. Retry with the same record ID.');
  }
  return result.data;
}
