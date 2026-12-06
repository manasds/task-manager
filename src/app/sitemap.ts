import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/** The live app entry point. Marketing, feature guides and FAQ live on https://trytasky.manasbuilds.me/. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/`, lastModified: '2026-12-06', changeFrequency: 'weekly', priority: 1 }];
}
