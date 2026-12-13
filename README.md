# Tasky

Tasky is a free offline task manager with a personal Kanban board, a weekly time-blocking calendar, and a focus timer that logs time to each task.

- [Open Tasky](https://tasky.manasbuilds.me)
- [Tasky landing page and feature guides](https://trytasky.manasbuilds.me/)
- [Tasky portfolio project](https://www.manasbuilds.me/projects/tasky)

## Connect an agent

Open **Account → Agent access** at `/agents` and copy the server URL. The production URL is `https://tasky.manasbuilds.me/api/mcp`. Choose Streamable HTTP in your client.

- For OAuth, start the connection from the client, sign in with Google and check the destination and permissions before approving. Tasky supports dynamic registration, authorization code with S256 PKCE and refresh tokens with `offline_access`. Request the matching read scope with each write scope.
- For a bot or client with custom headers, open **Advanced settings**, create a personal key and store it in the client's secret manager. Send `Authorization: Bearer <key>`. Keys start read-only, expire in 90 days and are shown once. Write access includes deletion. Revoke keys and OAuth connections on the same page.
- Only synced account data is visible. Guest data and unsynced local edits stay on the device.

Try “Find bookmarks about Postgres” or “Add a task for tomorrow to review the release notes.” Task edits and deletes need the latest version from `list_tasks` or `get_task`. Use `update_task` with status `completed` to finish a task. Bookmark reads return the saved URL and note. The agent can use its own browsing tools to read the linked page.

### Deployment and verification

Set `BETTER_AUTH_URL` to the public HTTPS origin and use the existing Google, Better Auth and Postgres settings in `.env.example`. Vercel builds apply the schema. Elsewhere run `pnpm db:migrate` against the intended database before starting the app. Keep the OAuth provider dedicated to this single MCP resource. The opaque token lookup assumes a single audience.

The endpoint accepts one JSON-RPC message per POST, up to 32 KiB, with 60 authenticated requests per account per minute. It opens no persistent stream. Calls, discovery and OAuth requests consume hosting quota. Avoid polling. The MCP save path defers previews until Canvas opens.

Run `pnpm lint`, `pnpm test` and `pnpm build`. Set `TEST_DATABASE_URL` to an isolated Postgres database to exercise OAuth, key revocation, account isolation, sync and concurrent saves. After deployment, verify the Google callback and consent screen from each target client.
