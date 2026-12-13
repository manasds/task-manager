'use client';

import { useActionState, useState } from 'react';
import { createKey } from './actions';

export default function KeyForm() {
  const [message, submit, pending] = useActionState(createKey, null);
  const [hidden, setHidden] = useState(false);

  return (
    <form action={submit} onSubmit={() => setHidden(false)} className="space-y-3 border-t border-slate-100 pt-5">
      <h2 className="font-medium">Personal key</h2>
      <p>For clients that use a Bearer token. Keys can read tasks and bookmarks and expire in 90 days.</p>
      <input name="name" required maxLength={60} aria-label="Key name" placeholder="Key name, e.g. My bot"
        className="w-full rounded-xl border border-slate-200 px-3 py-2" />
      <label className="flex items-center gap-2">
        <input name="write" type="checkbox" /> Also allow creating, editing and deleting
      </label>
      <button disabled={pending} className="btn-ink rounded-xl px-4 py-2 disabled:opacity-60">Create key</button>
      {!hidden && !pending && message && (
        <div role="status" className="space-y-2">
          {message.startsWith('tasky_key_') ? (
            <>
              <p>Copy this key now. You won’t see it again.</p>
              <input readOnly aria-label="New key" value={message} onFocus={e => e.target.select()}
                className="w-full rounded-lg bg-slate-100 p-2 font-mono text-xs" />
              <button type="button" className="underline" onClick={() => setHidden(true)}>Hide key</button>
            </>
          ) : message}
        </div>
      )}
    </form>
  );
}
