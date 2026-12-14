import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { transitionBoard } from './boardMotion';

interface Props {
  inputRef: React.RefObject<HTMLInputElement | null>;
  count: number;
  appliedQuery: string;
  onQuery: (value: string) => void;
  onClose: () => void;
}

export default function CanvasSearch({ inputRef, count, appliedQuery, onQuery, onClose }: Props) {
  const [text, setText] = useState('');
  const query = text.trim();

  // Keep typing immediate, but avoid taking a board snapshot for every keystroke.
  useEffect(() => {
    if (query === appliedQuery) return;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      transitionBoard(() => {
        if (!cancelled) onQuery(query);
      });
    }, 100);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, appliedQuery, onQuery]);

  return (
    <div role="search" className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-page pl-3 pr-1 focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-200">
      <Search aria-hidden className="size-4 shrink-0 text-slate-500" />
      <input
        ref={inputRef}
        autoFocus
        type="search"
        value={text}
        onChange={event => setText(event.target.value)}
        aria-label="Search canvas"
        placeholder="Search links, notes and sections"
        autoComplete="off"
        className="min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none sm:text-sm"
      />
      <span role="status" className="shrink-0 text-xs tabular-nums text-slate-500">
        {count}<span className="sr-only">{count === 1 ? ' matching link' : ' matching links'}</span>
      </span>
      <button
        type="button"
        onClick={onClose}
        title="Close search (Esc)"
        aria-label="Close search"
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
