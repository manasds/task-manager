import { getSessionUser } from '@/lib/session';
import { resource } from '@/lib/mcp/config';
import { pool } from '@/lib/db';
import ServerUrl from './ServerUrl';
import KeyForm from './KeyForm';
import { revoke } from './actions';
import Login from './login/page';

interface Connection { kind: string; id: string; name: string; scopes: string[]; expiry: string | null }

export default async function AgentsPage() {
  const user = await getSessionUser();

  if (!user) return <Login />;

  const { rows } = await pool.query<Connection>(
    `SELECT 'key' AS kind, id, name, scopes, to_char(expires_at, 'YYYY-MM-DD') AS expiry
     FROM agent_keys WHERE user_id = $1 AND expires_at > now()
     UNION ALL
     SELECT 'oauth', c."clientId", coalesce(c.name, c."clientId"), g.scopes, NULL
     FROM "oauthConsent" g JOIN "oauthClient" c USING ("clientId") WHERE g."userId" = $1`, [user.id]
  );

  return (
    <>
      <h1 className="text-2xl tracking-tight">Agent access</h1>
      <p>Paste this URL into your MCP client, then sign in to Tasky as {user.email} and approve access.</p>
      <ServerUrl url={resource} />
      <section className="space-y-3 border-t border-slate-100 pt-5">
        <h2 className="font-medium">Connected apps</h2>
        {!rows.length && <p className="text-slate-500">No connections yet.</p>}
        {rows.map(row => (
          <form key={row.kind + row.id} action={revoke} className="flex items-center justify-between gap-3">
            <input type="hidden" name="kind" value={row.kind} />
            <input type="hidden" name="id" value={row.id} />
            <div className="min-w-0 break-words">
              {row.name}
              <p className="text-xs text-slate-500">{row.expiry ? 'Personal key · Expires ' + row.expiry : 'OAuth'} · {row.scopes.join(', ')}</p>
            </div>
            <button className="text-red-600 hover:underline">Revoke</button>
          </form>
        ))}
      </section>
      <details className="border-t border-slate-100 pt-5">
        <summary className="cursor-pointer font-medium">Advanced settings</summary>
        <KeyForm />
      </details>
    </>
  );
}
