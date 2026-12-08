// What search engines, link previews and AI answer engines are told about the Tasky web app.
// Marketing, feature guides and FAQ live on the canonical landing site: https://trytasky.manasbuilds.me/.

/** The live web app origin. Previews and local copies still point canonical links here. */
export const SITE_URL = 'https://tasky.manasbuilds.me';

/** The canonical marketing and documentation site for Tasky. */
export const LANDING_URL = 'https://trytasky.manasbuilds.me';

export const SITE_NAME = 'Tasky';

export const SITE_AUTHOR = {
  name: 'Manas',
  url: 'https://www.manasbuilds.me',
} as const;

export const SITE_TITLE = 'Tasky – Free Daily Planner, Kanban Board & Focus Timer';

/** Kept under ~160 characters so search results show it whole. */
export const SITE_DESCRIPTION =
  'Free daily planner with a kanban task board, weekly time-blocking calendar, focus timer, and Build vs Learn time analytics. Works offline as a PWA.';

export const SITE_KEYWORDS = [
  'daily planner',
  'free daily planner',
  'personal kanban board',
  'task board',
  'focus timer',
  'pomodoro alternative',
  'time tracker',
  'time blocking calendar',
  'weekly planner',
  'offline productivity app',
  'pwa task manager',
  'read later canvas',
];

/** What the app does, in plain sentences. Each one is a feature in the app today. */
export const SITE_FEATURES = [
  'Personal kanban task board with To do, Doing, Done and Parking columns and drag-and-drop',
  'Tasks categorized as Build (creating) or Learn (studying) with priorities, deadlines, time estimates and subtasks',
  'Weekly time-blocking calendar for scheduling tasks onto days and hours alongside logged time',
  'Built-in focus timer that logs actual minutes worked directly to each task',
  'Focus analytics tracking daily logged time, Build vs Learn split, daily focus goal and streak',
  'Canvas: a visual read-later board for saving links, articles and YouTube videos grouped into sections',
  'Tasky Saver Chromium browser extension and Android PWA share sheet for one-click link saving',
  'Offline-first progressive web app (PWA) with instant guest mode and optional free Google cross-device sync',
  'Light and dark themes, keyboard shortcuts, and full JSON export and import',
];

export const LANDING_LINKS = [
  { href: `${LANDING_URL}/`, label: 'About Tasky' },
  { href: `${LANDING_URL}/features/`, label: 'Features' },
  { href: `${LANDING_URL}/faq/`, label: 'FAQ' },
] as const;

/**
 * Root JSON-LD graph for the app origin.
 * Uses the same canonical @id as trytasky.manasbuilds.me so search and answer engines
 * resolve the landing site and the live app as one Tasky entity.
 */
export function buildHomeJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        '@id': `${LANDING_URL}/#creator`,
        name: SITE_AUTHOR.name,
        url: SITE_AUTHOR.url,
      },
      {
        '@type': 'WebApplication',
        '@id': `${LANDING_URL}/#app`,
        name: SITE_NAME,
        url: `${SITE_URL}/`,
        mainEntityOfPage: `${LANDING_URL}/`,
        description: SITE_DESCRIPTION,
        applicationCategory: 'ProductivityApplication',
        applicationSubCategory: 'Daily Planner, Kanban Board, Focus Timer & Time Blocking Calendar',
        operatingSystem: 'Any (Web, macOS, Windows, Linux, Android, iOS via PWA)',
        browserRequirements: 'Requires JavaScript. Runs in any modern browser and installs as an offline PWA.',
        isAccessibleForFree: true,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
          url: `${SITE_URL}/`,
          availability: 'https://schema.org/InStock',
        },
        featureList: SITE_FEATURES,
        image: `${SITE_URL}/opengraph-image`,
        screenshot: `${SITE_URL}/opengraph-image`,
        softwareHelp: `${LANDING_URL}/faq/`,
        creator: { '@id': `${LANDING_URL}/#creator` },
      },
    ],
  };
}
