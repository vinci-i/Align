import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { mkdir, open, readFile, rename, rm, chmod, lstat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

// A private, dedicated directory. Do not share this directory between agent processes.
export function sessionStorage(projectUrl, env = process.env) {
  const directory = resolve(env.ALIGN_MCP_CONFIG_DIR || join(env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'align-mcp'));
  const file = join(directory, 'session.json');
  async function prepare() {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    if ((await lstat(directory)).isSymbolicLink()) throw new Error('The Align credential directory must not be a symbolic link.');
    await chmod(directory, 0o700);
  }
  async function read() {
    try {
      if ((await lstat(file)).isSymbolicLink()) throw new Error('The Align session file must not be a symbolic link.');
      await chmod(file, 0o600);
      const data = JSON.parse(await readFile(file, 'utf8'));
      if (data.project !== projectUrl) throw new Error('The saved session belongs to another Supabase project. Use a separate ALIGN_MCP_CONFIG_DIR.');
      return data.values;
    } catch (error) {
      if (error.code === 'ENOENT') return {};
      throw error;
    }
  }
  async function write(values) {
    await prepare();
    const temporary = join(directory, `.session-${randomUUID()}.tmp`);
    try {
      const handle = await open(temporary, 'wx', 0o600);
      try { await handle.writeFile(JSON.stringify({ project: projectUrl, values })); }
      finally { await handle.close(); }
      await rename(temporary, file);
    } finally { await rm(temporary, { force: true }); }
  }
  // Supabase can update its PKCE verifier and session in quick succession.
  let pending = Promise.resolve();
  const update = (change) => {
    const operation = pending.then(async () => { const values = await read(); change(values); await write(values); });
    pending = operation.catch(() => {});
    return operation;
  };
  return {
    getItem: async (key) => { await pending; await prepare(); return (await read())[key] ?? null; },
    setItem: (key, value) => update(values => { values[key] = value; }),
    removeItem: (key) => update(values => { delete values[key]; }),
    clear: async () => { await pending; await rm(file, { force: true }); },
  };
}
