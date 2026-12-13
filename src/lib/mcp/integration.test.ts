import assert from 'node:assert/strict';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { it } from 'node:test';

if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.BETTER_AUTH_URL = 'http://localhost:3108';
  process.env.BETTER_AUTH_SECRET = randomUUID() + randomUUID();
}

it('rejects session cookies and extension credentials before querying Postgres', async () => {
  const { POST } = await import('../../app/api/mcp/route');

  const request = new Request('https://example.org/api/mcp', {
    method: 'POST', headers: { cookie: 'session=example', authorization: 'Bearer tsk_example' },
  });

  const response = await POST(request);
  assert.equal(response.status, 401);
  assert.match(response.headers.get('www-authenticate') ?? '', /oauth-protected-resource/);
});

it('isolates MCP accounts, syncs task versions, limits tools and verifies OAuth PKCE', async t => {
  if (!process.env.TEST_DATABASE_URL) return t.skip('TEST_DATABASE_URL not set');

  const { ensureMigrated, pool } = await import('../db');
  const { auth } = await import('../auth');
  const { POST, GET } = await import('../../app/api/mcp/route');
  const { issueKey, disconnect } = await import('./access');
  const { pullChanges } = await import('../sync');
  const { origin, resource } = await import('./config');
  const user = randomUUID();
  const other = randomUUID();
  let clientId = '';

  try {
    await ensureMigrated();

    for (const uid of [user, other]) {
      await pool.query('INSERT INTO "user" (id,name,email,"emailVerified") VALUES ($1,$1,$2,true)', [uid, uid + '@example.org']);
    }

    const key = await issueKey(user, 'test', true);
    const read = await issueKey(user, 'read', false);
    const foreign = await issueKey(other, 'foreign', true);
    assert.ok(key && read && foreign);

    function rpc(token: string, method: string, params = {}, source = origin) {
      return POST(new Request(resource, {
        method: 'POST', headers: {
          authorization: 'Bearer ' + token, origin: source,
          accept: 'application/json, text/event-stream', 'content-type': 'application/json',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      }));
    }

    async function call(token: string, name: string, args = {}, fail = false) {
      const response = await rpc(token, 'tools/call', { name, arguments: args });
      const body = await response.json();

      if (fail) return assert.ok(body.error || body.result?.isError, JSON.stringify(body));

      assert.ok(body.result && !body.result.isError, JSON.stringify(body));

      return JSON.parse(body.result.content[0].text);
    }

    assert.equal(GET().status, 405);
    assert.equal((await rpc('tsk_extension', 'tools/list')).status, 401);
    assert.equal((await rpc(key, 'tools/list', {}, 'https://other.example')).status, 403);

    const init = await (await rpc(key, 'initialize', {
      protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' },
    })).json();

    assert.equal(init.result.serverInfo.name, 'tasky');
    assert.equal((await (await rpc(read, 'tools/list')).json()).result.tools.length, 5);
    const input = { title: 'Ship', date: '2026-12-13' };
    await call(read, 'create_task', input, true);
    await call(key, 'create_task', { ...input, date: '2026-02-30' }, true);
    const { task, version } = await call(key, 'create_task', input);
    const ref = { id: task.id, version };
    await call(foreign, 'get_task', { id: task.id }, true);
    await call(foreign, 'delete_task', ref, true);
    assert.equal((await call(read, 'list_tasks', { query: 'ship' })).tasks.length, 1);
    const done = await call(key, 'update_task', { ...ref, status: 'completed' });
    assert.ok(done.task.completedAt);
    await call(key, 'update_task', { ...ref, title: 'stale' }, true);
    await call(key, 'delete_task', ref, true);
    assert.equal((await pullChanges(user, version)).rows[0].data?.status, 'completed');
    await call(key, 'delete_task', { id: task.id, version: done.version });
    assert.equal((await pullChanges(user, done.version)).rows[0].data, null);

    await call(key, 'add_bookmark', { url: 'file:///tmp' }, true);

    const [link, second] = await Promise.all([
      call(key, 'add_bookmark', { url: 'https://example.org', note: 'Read later' }),
      call(key, 'add_bookmark', { url: 'https://example.com' }),
    ]);

    assert.equal(link.section.id, second.section.id);
    assert.equal((await call(read, 'list_sections')).length, 1);
    assert.equal((await call(read, 'list_bookmarks', { query: 'later' })).bookmarks[0].id, link.id);
    await call(foreign, 'delete_bookmark', { id: link.id }, true);
    await call(key, 'update_bookmark', { id: link.id, status: 'done' });
    assert.equal((await call(read, 'get_bookmark', { id: link.id })).status, 'done');
    await call(key, 'delete_bookmark', { id: link.id });

    const session = randomUUID();
    await pool.query(`INSERT INTO "session" (id,token,"userId","expiresAt") VALUES ($1,$1,$2,now()+interval '1 hour')`, [session, user]);
    const signature = createHmac('sha256', process.env.BETTER_AUTH_SECRET ?? '').update(session).digest('base64');
    const cookie = 'better-auth.session_token=' + encodeURIComponent(session + '.' + signature);
    const redirect = 'http://127.0.0.1:4567/callback';
    const verifier = randomUUID() + randomUUID();
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const base = origin + '/api/auth/oauth2/';

    const registration = await auth.handler(new Request(base + 'register', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_name: 'test', redirect_uris: [redirect], token_endpoint_auth_method: 'none',
        grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'],
      }),
    }));

    const registered = await registration.json();
    assert.ok(registered.client_id, JSON.stringify(registered));
    clientId = registered.client_id;

    const query = new URLSearchParams({
      client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: 'tasks:read offline_access',
      code_challenge: challenge, code_challenge_method: 'S256', state: randomUUID(), resource,
    });

    const authorization = await auth.handler(new Request(base + 'authorize?' + query, {
      headers: { cookie, accept: 'text/html' },
    }));

    const location = authorization.headers.get('location') ?? '';
    assert.match(location, /agents\/consent/);

    const consent = await auth.handler(new Request(base + 'consent', {
      method: 'POST', headers: { cookie, origin, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ accept: true, oauth_query: location.split('?')[1] }),
    }));

    const approved = await consent.json();
    assert.ok(approved.url, JSON.stringify(approved));
    const code = new URL(approved.url).searchParams.get('code');
    assert.ok(code);

    const exchange = await auth.handler(new Request(base + 'token', {
      method: 'POST', body: new URLSearchParams({
        code, grant_type: 'authorization_code', client_id: clientId, redirect_uri: redirect,
        code_verifier: verifier, resource,
      }),
    }));

    const tokens = await exchange.json();
    assert.ok(tokens.access_token && tokens.refresh_token, JSON.stringify(tokens));
    assert.equal((await (await rpc(tokens.access_token, 'tools/list')).json()).result.tools.length, 2);

    const refresh = await auth.handler(new Request(base + 'token', {
      method: 'POST', body: new URLSearchParams({
        grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: clientId, resource,
      }),
    }));

    const rotated = await refresh.json();
    assert.ok(rotated.access_token && rotated.refresh_token);
    assert.notEqual(rotated.refresh_token, tokens.refresh_token);
    assert.equal((await rpc(rotated.access_token, 'tools/list')).status, 200);
    await disconnect(user, clientId);
    assert.equal((await rpc(rotated.access_token, 'tools/list')).status, 401);
    assert.equal((await rpc(tokens.access_token, 'tools/list')).status, 401);
    await pool.query('UPDATE agent_usage SET requests = 60, bucket = date_trunc(\'minute\', now()) WHERE user_id = $1', [user]);
    assert.equal((await rpc(key, 'tools/list')).status, 429);
    await pool.query('DELETE FROM agent_keys WHERE user_id = $1', [user]);
    assert.equal((await rpc(key, 'tools/list')).status, 401);
  } finally {
    await pool.query('DELETE FROM "user" WHERE id IN ($1, $2)', [user, other]);
    await pool.query('DELETE FROM "oauthClient" WHERE "clientId" = $1', [clientId]);
    await pool.end();
  }
});
