import { createHash } from 'node:crypto';
import { SITE_URL } from '../site';

export const origin = process.env.NODE_ENV === 'development'
  ? `http://localhost:${process.env.PORT ?? 3000}`
  : new URL(process.env.BETTER_AUTH_URL || SITE_URL).origin;

export const resource = origin + '/api/mcp';
export const scopes = ['tasks:read', 'tasks:write', 'bookmarks:read', 'bookmarks:write', 'offline_access'];
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
