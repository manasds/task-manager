'use client';

import { oauthProviderClient } from '@better-auth/oauth-provider/client';
import { createAuthClient } from 'better-auth/react';
import { useState } from 'react';

const client = createAuthClient({ plugins: [oauthProviderClient()] });

export default function Login() {
  const [failed, setFailed] = useState(false);

  async function login() {
    try {
      const { error } = await client.signIn.social({ provider: 'google', callbackURL: '/agents' });

      if (error) setFailed(true);
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <h1 className="text-2xl tracking-tight">Connect to Tasky</h1>
      <p>Sign in to review which tasks and bookmarks your agent can access.</p>
      <button onClick={login} className="btn-ink rounded-xl px-4 py-2">Continue with Google</button>
      {failed && <p role="alert">Could not sign in. Start the connection again.</p>}
    </>
  );
}
