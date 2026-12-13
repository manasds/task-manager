import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Agent access', robots: { index: false, follow: false } };

export default function AgentsLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-page px-4 py-12 text-sm text-slate-700">
      <div className="mx-auto max-w-lg space-y-5">
        <Link href="/" className="text-slate-500 hover:underline">← Tasky</Link>
        <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 pop-shadow">
          {children}
        </div>
      </div>
    </main>
  );
}
