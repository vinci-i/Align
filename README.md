# Align

Codex and LightSprint share vinci-i/Align. Use Node 22.12+ and npm install, then npm run dev (port 5173). Run npm run build for production. Review changes in a branch before merging to main.

Try without saving keeps the exercise in memory. Use synthetic entries for testing. The default Supabase project is live. Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for a separate test project. Never expose service-role credentials. The included SQL was already applied to the Singapore project. Apply it only to an empty database.

Follow the [email sign-in setup](docs/email-sign-in.md) to configure Supabase email delivery and test browser and MCP sign-in before inviting external users. Verify saving, account switching and reload in a browser before release.

## Personal AI agents

Use the local MCP server to guide Align activities and save approved reflections from your personal agent.
See [MCP setup and privacy](docs/mcp.md) for email sign-in, client configuration, available tools, and disconnection.
Notebook text retrieved through MCP reaches your connected AI provider.

## Release checks

The initial migration alone does not create the notebook. Check for journal.sql tables and the notes JSONB column before applying the per-entry deletion migration. Never rerun initial schema scripts against the live project. Confirm the website and email redirects in docs/email-sign-in.md before inviting users.

For a synthetic mobile smoke test, install Playwright and Chromium, build with the root base path, run npm run preview, then node tests/mobile.mjs. The test uses sample data only. Also check a real phone keyboard and resume after backgrounding. Unload prompts cannot recover text after the OS terminates a tab. Use Save for later before leaving capture.

Support prompts match a limited set of phrases locally. They do not assess risk or notify anyone. Keep manual access available even when no phrase matches.
