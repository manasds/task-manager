import { randomBytes, randomUUID } from 'node:crypto';
import { pool } from '../db';
import { digest, scopes } from './config';

export interface Access { userId: string; scopes: string[]; requests: number }

export async function authorize(header: string | null) {
  const match = /^Bearer (tasky_key_|tasky_at_)([a-zA-Z0-9_-]{32,128})$/i.exec(header ?? '');

  if (!match) return null;

  const personal = match[1] === 'tasky_key_';

  const lookup = personal
    ? 'SELECT user_id, scopes FROM agent_keys WHERE token_hash = $1 AND expires_at > now()'
    : `SELECT a."userId" AS user_id, a.scopes FROM "oauthAccessToken" a
       JOIN "oauthClient" c ON c."clientId" = a."clientId" AND c.disabled IS NOT TRUE
       JOIN "oauthConsent" g ON g."clientId" = a."clientId" AND g."userId" = a."userId"
       WHERE a.token = $1 AND a."expiresAt" > now() AND g.scopes @> a.scopes`;

  // Share a fixed minute budget across credentials and serverless instances.
  const { rows } = await pool.query<Access>(
    `WITH authorized AS (${lookup}), usage AS (
       INSERT INTO agent_usage AS u (user_id, bucket, requests)
       SELECT DISTINCT user_id, date_trunc('minute', now()), 1 FROM authorized
       ON CONFLICT (user_id) DO UPDATE SET bucket = excluded.bucket,
         requests = CASE WHEN u.bucket = excluded.bucket THEN u.requests + 1 ELSE 1 END
       RETURNING user_id, requests
     )
     SELECT user_id AS "userId", scopes, requests FROM authorized JOIN usage USING (user_id)`,
    [digest(personal ? match[1] + match[2] : match[2])]
  );

  return rows[0] ?? null;
}

export async function issueKey(user: string, name: string, writable: boolean) {
  const token = 'tasky_key_' + randomBytes(32).toString('base64url');
  const permissions = scopes.filter(s => s.endsWith(':read') || (writable && s.endsWith(':write')));

  const { rowCount } = await pool.query(
    `INSERT INTO agent_keys (id, user_id, name, token_hash, scopes)
     SELECT $1, $2, $3, $4, $5::jsonb
     WHERE (SELECT count(*) FROM agent_keys WHERE user_id = $2 AND expires_at > now()) < 10`,
    [randomUUID(), user, name, digest(token), JSON.stringify(permissions)]
  );

  return rowCount ? token : null;
}

export async function disconnect(user: string, client: string) {
  await pool.query(
    `WITH access AS (
        DELETE FROM "oauthAccessToken" WHERE "userId" = $1 AND "clientId" = $2
     ), refresh AS (
        DELETE FROM "oauthRefreshToken" WHERE "userId" = $1 AND "clientId" = $2
     )
     DELETE FROM "oauthConsent" WHERE "userId" = $1 AND "clientId" = $2`, [user, client]
  );
}
