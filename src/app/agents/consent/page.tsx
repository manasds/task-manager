'use client';

import { useEffect, useState } from 'react';
import { z } from 'zod';
import { getSessionEmail } from '@/auth/client';

const permissions = new Map([
  ['tasks:read', 'Read your tasks, notes and time logs'],
  ['tasks:write', 'Create, edit and delete tasks'],
  ['bookmarks:read', 'Read bookmarks, notes and sections'],
  ['bookmarks:write', 'Create, edit and delete bookmarks'],
  ['offline_access', 'Stay connected when you close Tasky'],
]);

interface RequestDetails { email: string; destination: string; scopes: string[] }

export default function Consent() {
  const [details, setDetails] = useState<RequestDetails>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const query = new URLSearchParams(window.location.search);
      const email = await getSessionEmail();
      const destination = new URL(query.get('redirect_uri') ?? '').origin;
      const scopes = query.get('scope')?.split(' ') ?? [];

      if (scopes.some(s => s.endsWith(':write') && !scopes.includes(s.replace(':write', ':read')))) {
        return setFailed(true);
      }

      if (!email || !query.has('sig') || destination === 'null' || !scopes.length || scopes.some(s => !permissions.has(s))) {
        return setFailed(true);
      }

      setDetails({ email, destination, scopes });
    })().catch(() => setFailed(true));
  }, []);

  async function decide(accept: boolean) {
    setBusy(true);

    try {
      const response = await fetch('/api/auth/oauth2/consent', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ accept, oauth_query: window.location.search.slice(1) }),
      });

      if (!response.ok) throw new Error('Consent failed');

      const { url } = z.object({ url: z.url() }).parse(await response.json());
      window.location.replace(url);
    } catch {
      setFailed(true);
    }
  }

  if (failed) return <p role="alert">Could not verify this request. Restart the connection in your agent.</p>;

  if (!details) return <p>Checking your account…</p>;

  return (
    <>
      <h1 className="text-2xl tracking-tight">Allow access to Tasky?</h1>
      <p className="break-all">Only approve if you trust <strong>{details.destination}</strong> with {details.email}.</p>
      <ul className="list-disc space-y-2 pl-5">
        {details.scopes.map(s => <li key={s}>{permissions.get(s)}</li>)}
      </ul>
      <p>You can revoke access in the Tasky account menu under Agent access.</p>
      <div className="flex justify-end gap-4">
        <button disabled={busy} onClick={() => decide(false)}>Deny</button>
        <button disabled={busy} onClick={() => decide(true)} className="btn-ink rounded-xl px-4 py-2">Allow</button>
      </div>
    </>
  );
}
