import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { authorize } from '@/lib/mcp/access';
import { origin, scopes } from '@/lib/mcp/config';
import { createServer } from '@/lib/mcp/server';

export const runtime = 'nodejs';

export function GET() {
  return new Response(null, { status: 405, headers: { Allow: 'POST' } });
}

export async function POST(request: Request) {
  const source = request.headers.get('origin');

  if (source !== null && source !== origin) return new Response(null, { status: 403 });

  const access = await authorize(request.headers.get('authorization'));

  if (!access) {
    const metadata = origin + '/.well-known/oauth-protected-resource/api/mcp';

    return new Response(null, {
      status: 401,
      headers: { 'WWW-Authenticate': `Bearer resource_metadata="${metadata}", scope="${scopes.join(' ')}"` },
    });
  }

  if (access.requests > 60) return new Response(null, { status: 429, headers: { 'Retry-After': '60' } });

  const maxBytes = 32 * 1024;

  if (Number(request.headers.get('content-length')) > maxBytes) return new Response(null, { status: 413 });

  const body = await request.arrayBuffer();

  if (body.byteLength > maxBytes) return new Response(null, { status: 413 });

  const parsed = await new Response(body).json().catch(() => null);

  if (!parsed || Array.isArray(parsed)) {
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Expected one request.' } }, { status: 400 });
  }

  const server = createServer(access);

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined, enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(request, { parsedBody: parsed });
    response.headers.set('Cache-Control', 'private, no-store');

    return response;
  } finally {
    await server.close();
  }
}
