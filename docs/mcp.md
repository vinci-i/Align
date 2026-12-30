# Use Align from a personal AI agent

Align provides a local Model Context Protocol (MCP) server over standard input and output.
Use a desktop or command-line agent that supports local MCP servers.
Remote-only clients cannot connect to this server.

The server guides the same activities as the Align app:

- Explore a thought, choose thinking styles, and write a balanced perspective.
- Save a draft and continue it later.
- Record a Noticing reflection, an optional personal pattern, and underlying feelings.
- Read requested notebook entries and previous practice attempts.
- Practice another reframe, another thinking style, noticing again, or a planned response.
- Read the ten thinking styles and their learning examples.

Learning and new reflection guidance work without an account.
Notebook tools require an existing Align account.
Create your account in the Align app first.

## 1. Prepare the Supabase project

The project owner must permit this exact additional redirect URL in Supabase Auth:

```text
http://127.0.0.1:53682/callback
```

Keep the app’s existing redirect URLs.
Do not permit wildcard redirects.
Follow the [email sign-in setup](email-sign-in.md) to configure SMTP and test delivery to an existing Align account.
Use the standard confirmation link in the email template for the PKCE exchange.
Supabase redirects that link to the local callback with an authorization code.
The local process exchanges the code with its private verifier.

The project needs the existing tables and policies from the initial migration and `journal.sql`.
This feature adds no database migration.
Never apply `journal.sql` twice.
Use a separate Supabase test project for integration checks.
The repository’s default project is live.

## 2. Install the server

Install Node.js 22.12 or later.
Clone this repository, then execute these commands in the repository directory:

```bash
npm ci
npm run mcp:login
```

Enter your Align email in the local terminal.
Open the email link on the same computer within five minutes.
Keep the terminal open until it confirms the connection.
The sign-in process binds only to `127.0.0.1:53682`.
It closes the local callback after sign-in or timeout.

Stop existing Align MCP processes before you sign in to another account.
Start a new connection after sign-in.
Use one MCP process per credential directory to prevent concurrent refresh conflicts.

The server stores refresh credentials in `~/.config/align-mcp/session.json` by default.
It uses `$XDG_CONFIG_HOME/align-mcp` when you define `XDG_CONFIG_HOME`.
The directory permits access by its owner only.
The file permits reading and writing by its owner only.
This is a local plaintext credential file, not an operating system keychain.
Do not share it or commit it.

## 3. Configure your agent

Add this entry to your agent’s local MCP configuration.
Replace the path with the absolute path to your checkout.
Use an absolute Node executable path if the agent cannot find `node`.

```json
{
  "mcpServers": {
    "align": {
      "command": "node",
      "args": ["/absolute/path/to/Align/mcp/index.mjs"]
    }
  }
}
```

Start Node directly in the agent configuration.
The server reserves standard output for MCP messages.
This server does not expose an HTTP MCP endpoint or a hosted OAuth connector.
Client configuration names can differ, but the command and argument remain the same.

For a separate Supabase project, set both variables for login and for the agent process:

```bash
export ALIGN_SUPABASE_URL=https://your-project.supabase.co
export ALIGN_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
export ALIGN_MCP_CONFIG_DIR="$HOME/.config/align-mcp-test"
npm run mcp:login
```

```json
{
  "mcpServers": {
    "align": {
      "command": "node",
      "args": ["/absolute/path/to/Align/mcp/index.mjs"],
      "env": {
        "ALIGN_SUPABASE_URL": "https://your-project.supabase.co",
        "ALIGN_SUPABASE_PUBLISHABLE_KEY": "your-publishable-key",
        "ALIGN_MCP_CONFIG_DIR": "/absolute/path/to/private/align-mcp-test"
      }
    }
  }
}
```

These settings are independent of the browser’s `VITE_` settings.
The server accepts only publishable keys and legacy anon keys.
It rejects admin keys.
Never use a service-role key.

## 4. Start an activity

Try these requests in your agent:

- “Use Align to help me reframe a thought. Ask one question at a time.”
- “Guide me through Align Noticing. Keep this reflection unsaved.”
- “Read my latest five Align reframes and let me choose one to practice.”
- “Continue this Align draft. Show the complete entry before you save it.”

The server also provides `reframe` and `noticing` prompts.
The `align://thinking-styles` resource contains learning content without notebook records.
Agents can use the tools even when they do not support prompts or resources.

| Tool | Behavior |
| --- | --- |
| `align_list_activities` | Returns activities, style IDs, names, examples, and coaching instructions. |
| `align_get_activity` | Returns questions and a new `save_id`. Practice also reads the selected entry and attempts. |
| `align_list_entries` | Returns a bounded page with an optional kind filter and a `next_offset`. |
| `align_get_entry` | Returns one entry and its practice history. |
| `align_save_entry` | Creates an entry or completes an existing draft after approval. |
| `align_save_practice` | Appends an approved practice attempt without changing the completed entry. |

All notebook tools use the authenticated user’s ID.
The tools do not accept a user ID or permit an account deletion.
Supabase row policies also apply to every notebook request.
Completed entries remain immutable through MCP.
Draft updates require the row to remain a draft when Supabase applies the update.

Use `source: "notebook"` for current entries.
Use `source: "legacy"` to read older `align_thoughts` entries and practice them.
Query both sources when the user requests the entire notebook.
Legacy entries appear as reframes.
New entries always use the current notebook table.

### Save approved words

Show the complete record to the user before each save.
Set `user_confirmed: true` only after the user approves that record.
This field records the agent’s assertion of approval.
The MCP server cannot independently inspect the user’s conversation.
Configure the agent to request approval for write tools when it supports that control.

Use the activity’s `save_id` for a new entry or practice attempt.
Use the existing entry ID to continue a draft.
Use that same ID when a response fails and the agent retries.
An identical retry returns `already_saved: true` instead of another record.
A changed payload cannot replace a completed entry or a previous practice attempt.

```json
{
  "id": "<save_id from align_get_activity>",
  "user_confirmed": true,
  "kind": "Reframe",
  "original": "I delayed one task. I am lazy.",
  "pattern_ids": ["p9"],
  "notes": {"Labelling": "I used one action to judge my whole character."},
  "reframe": "I delayed a difficult task. I can write the first sentence."
}
```

Use the canonical names from the activity choices for pattern practice answers.
Separate multiple names with ` · ` for `spot_pattern`.
`practice_reframe` requires one style name in `answer` and a new balanced thought in `followup`.
`plan_response` requires an early sign in `answer` and a planned response in `followup`.
Other practice activities permit an optional `followup`.
MCP permits early-sign planning for any Noticing entry, including one without a repeated personal pattern.

## Privacy and disconnection

The browser app keeps its automatic coaching on the device.
When you use MCP, your connected AI provider receives the text you share and the notebook text its tools retrieve.
Only connect an agent and provider that you trust with this information.
The MCP server does not contact an AI provider itself.
It contacts the selected Supabase project for authentication and requested notebook operations.
It does not log credentials or journal text.

To remove local credentials:

```bash
npm run mcp:login -- --logout
```

Stop all running Align MCP processes, then remove the agent’s MCP configuration if you want to disconnect it.
Local logout removes the saved credentials.
It cannot revoke credentials that another process already loaded into memory.
Use Supabase session revocation if a credential file was exposed.

## Troubleshooting and checks

- If the email opens the Align website, ask the project owner to permit the exact local redirect URL.
- If no email arrives, confirm the existing account, SMTP configuration, and Supabase email limits.
- If the callback fails, request another email link from the same terminal.
- If the port is occupied, stop the previous login command or the other process that uses port 53682.
- If a notebook tool requests sign-in, stop the MCP process, repeat login, and restart the agent connection.
- If the project differs, use a separate credential directory and repeat login for that project.
- If the notebook upgrade is incomplete, ask the project owner to inspect the existing schema before applying SQL.

CI runs `npm run test:mcp` and the browser build for pull requests.
Protocol tests use the official MCP client and synthetic Supabase responses.
They cover local stdio discovery, input validation, account scope, private storage, callback handling, drafts, and practice saves.
They do not send email or access the live project.
Before release, test an email login and two-account isolation against a dedicated Supabase test project.
