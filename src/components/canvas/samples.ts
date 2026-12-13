import type { CanvasTile } from '@/types/canvas';

// Display only. Keep examples out of the user's canvas and its write queue.
const links: Pick<CanvasTile, 'title' | 'url' | 'kind'>[] = [
  {
    kind: 'youtube',
    title: 'Inside the Mind of a Master Procrastinator',
    url: 'https://www.youtube.com/watch?v=arj7oStGLkU',
  },
  {
    kind: 'blog',
    title: 'How to Stop Procrastinating with the 2-Minute Rule',
    url: 'https://jamesclear.com/how-to-stop-procrastinating',
  },
  {
    kind: 'article',
    title: 'Maker’s Schedule, Manager’s Schedule',
    url: 'https://www.paulgraham.com/makersschedule.html',
  },
];

export const canvasSamples = links.map(link => ({
  ...link,
  id: link.url,
  status: 'active' as const,
  createdAt: null,
  image: null,
  note: '',
}));
