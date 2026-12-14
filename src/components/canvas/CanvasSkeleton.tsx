import React from 'react';

function SectionSkeleton({ cards }: { cards: number }) {
  return (
    <div className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-tray p-2.5">
      <div className="mb-3 mt-0.5 h-2.5 w-1/3 rounded-full bg-slate-300" />
      <div className="grid grid-cols-2 gap-2">
        {Array.from({ length: cards }, (_, index) => (
          <div key={index} className="aspect-[224/196] overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="h-3/5 bg-slate-200" />
            <div className="mx-2 mt-2 h-2 rounded-full bg-slate-200" />
            <div className="ml-2 mt-2 h-1.5 w-2/5 rounded-full bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CanvasSkeleton() {
  return (
    <div role="status" className="pointer-events-none absolute inset-0 overflow-hidden">
      <span className="sr-only">Loading your canvas…</span>
      <div aria-hidden="true" className="px-4 pt-3 motion-safe:animate-pulse sm:hidden">
        <div className="mb-1 flex gap-1.5">
          {['w-10', 'w-20', 'w-16', 'w-14'].map(width => (
            <div key={width} className={`h-6 rounded-full bg-slate-200 ${width}`} />
          ))}
        </div>
        {['w-28', 'w-20', 'w-32', 'w-24'].map(width => (
          <div key={width} className="border-b border-slate-100 py-5">
            <div className={`h-4 rounded-full bg-slate-200 ${width}`} />
            <div className="mt-2 flex items-center gap-2">
              <div className="h-4 w-10 rounded-full bg-slate-200" />
              <div className="h-2 w-1/3 rounded-full bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
      <div
        aria-hidden="true"
        className="absolute inset-0 hidden items-center justify-center px-5 pb-16 sm:flex"
        style={{ backgroundImage: 'radial-gradient(rgb(148 163 184 / 0.18) 1px, transparent 1px)', backgroundSize: '14px 14px' }}
      >
        <div className="flex w-full max-w-[924px] items-start gap-4 motion-safe:animate-pulse">
          <SectionSkeleton cards={4} />
          <SectionSkeleton cards={3} />
          <div className="hidden min-w-0 flex-1 lg:block">
            <SectionSkeleton cards={2} />
          </div>
        </div>
        <div className="absolute bottom-4 h-10 w-72 rounded-2xl border border-slate-200 bg-tray motion-safe:animate-pulse" />
      </div>
    </div>
  );
}
