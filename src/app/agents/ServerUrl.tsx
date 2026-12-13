'use client';

import { useRef, useState } from 'react';

export default function ServerUrl({ url }: { url: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Copied');
    } catch {
      field.current?.focus();
      field.current?.select();
      setMessage('Copy the selected URL manually.');
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor="server-url" className="font-medium">MCP server URL</label>
      <div className="flex items-center gap-2">
        <input id="server-url" ref={field} readOnly value={url} onFocus={event => event.target.select()}
          className="min-w-0 flex-1 rounded-xl bg-slate-100 px-3 py-2.5 font-mono text-xs" />
        <button type="button" onClick={copyUrl} onBlur={() => setMessage('')}
          className="btn-ink rounded-xl px-4 py-2">Copy URL</button>
      </div>
      <p role="status" className="text-xs text-slate-600 empty:hidden">{message}</p>
    </div>
  );
}
