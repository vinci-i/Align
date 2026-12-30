# Align

Codex and LightSprint share vinci-i/Align. Use Node 22.12+ and npm install, then npm run dev (port 5173). Run npm run build for production. Review changes in a branch before merging to main.

Try without saving keeps the exercise in memory. Use synthetic entries for testing. The default Supabase project is live. Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for a separate test project. Never expose service-role credentials. The included SQL was already applied to the Singapore project. Apply it only to an empty database.

Follow the [email sign-in setup](docs/email-sign-in.md) to configure Supabase email delivery and test browser and MCP sign-in before inviting external users. Verify saving, account switching and reload in a browser before release.

## Personal AI agents

Use the local MCP server to guide Align activities and save approved reflections from your personal agent.
See [MCP setup and privacy](docs/mcp.md) for email sign-in, client configuration, available tools, and disconnection.
Notebook text retrieved through MCP reaches your connected AI provider.
