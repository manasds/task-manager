import { origin, resource, scopes } from '@/lib/mcp/config';

export function GET() {
  return Response.json({
    resource,
    authorization_servers: [origin + '/api/auth'],
    scopes_supported: scopes,
    bearer_methods_supported: ['header'],
  });
}
