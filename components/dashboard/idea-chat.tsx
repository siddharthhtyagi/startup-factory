'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';

export function IdeaChat({ hasIdea, enabled = true, needsPasscode = false }: { hasIdea: boolean; enabled?: boolean; needsPasscode?: boolean }) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // the agents work in the background, so keep the page fresh
  useEffect(() => {
    if (!hasIdea) return;
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [router, hasIdea]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/ideas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, passcode }) });
    const body = (await res.json().catch(() => ({}))) as { error?: string; ideaId?: string };
    if (!res.ok) return setError(body.error ?? 'Something went wrong.');
    setText('');
    start(() => router.push(`/?idea=${body.ideaId}`));
  }

  if (!enabled)
    return (
      <p className="rounded-2xl border border-black/10 bg-white/80 p-4 text-sm text-zinc-600">
        The idea chat is off for this demo. Open a run from Tasks done to see the agents at work.
      </p>
    );

  return (
    <form onSubmit={submit} className="rounded-2xl border border-black/10 bg-white p-3 shadow-[0_10px_30px_-15px_rgba(0,0,0,0.3)] focus-within:ring-2 focus-within:ring-zinc-900/10">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
        }}
        rows={3}
        maxLength={1500}
        placeholder={hasIdea ? 'Pitch another idea…' : 'Describe your startup idea. Who is it for, and what problem does it solve?'}
        className="w-full resize-none bg-transparent px-1 text-[15px] leading-relaxed outline-none placeholder:text-zinc-400"
      />
      <div className="flex items-center justify-between gap-3 pt-2">
        <p className="text-xs text-zinc-500">{error ?? 'Customer development and product development agents pick this up on the Vercel Board.'}</p>
        {needsPasscode && (
          <input
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="Demo passcode"
            aria-label="Demo passcode"
            className="w-36 shrink-0 rounded-lg border border-black/10 px-3 py-2 text-sm outline-none focus:border-zinc-400"
          />
        )}
        <button
          type="submit"
          disabled={pending || text.trim().length < 10 || (needsPasscode && !passcode)}
          className="shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition disabled:opacity-40"
        >
          {pending ? 'Sending…' : 'Validate idea'}
        </button>
      </div>
    </form>
  );
}
