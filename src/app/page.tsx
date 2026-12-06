import type { Metadata } from 'next';
import OrbitApp from '@/App';
import { JsonLd } from '@/components/seo/JsonLd';
import { CloudUser } from '@/types/document';
import { getSessionUser } from '@/lib/session';
import { buildHomeJsonLd } from '@/lib/site';

// The page reads the session cookie, so it must render per request, never at build time.
export const dynamic = 'force-dynamic';

// Only the home page names itself canonical; the layout's metadata would hand it to every page.
export const metadata: Metadata = { alternates: { canonical: '/' } };

const HOME_JSON_LD = JSON.stringify(buildHomeJsonLd());

export default async function HomePage() {
  let user: CloudUser | null = null;
  let sessionError = false;

  try {
    // Without a session cookie this answers without touching Postgres, so visitors don't wake it.
    user = await getSessionUser();
  } catch (error) {
    // Let the client fall back to the last known user instead of failing the page.
    console.error(error);
    sessionError = true;
  }

  return (
    <>
      <JsonLd json={HOME_JSON_LD} />
      <OrbitApp initialUser={user} sessionError={sessionError} />
    </>
  );
}
