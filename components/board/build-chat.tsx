'use client';

import { AnimatePresence, motion } from 'motion/react';
import { Hammer, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

type Msg = { id: string; who: 'founder' | 'engineer'; text: string; at: string };

/** #77 Build opens a chat with engineer-1, who answers with everything the agents found */
export function BuildChat({ ideaRef, idea }: { ideaRef: string; idea: string }) {
  const [thread, setThread] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch(`/api/build?ref=${encodeURIComponent(ideaRef)}`)
        .then((r) => r.json())
        .then((d: { thread: string | null; messages?: Msg[] }) => {
          if (stop) return;
          setThread(d.thread);
          setMessages(d.messages ?? []);
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 3000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [ideaRef]);

  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), [messages.length]);

  async function send(message: string) {
    setBusy(true);
    setError(null);
    const res = await fetch('/api/build', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ref: ideaRef, idea, text: message }) });
    const body = (await res.json().catch(() => ({}))) as { error?: string; thread?: string };
    setBusy(false);
    if (!res.ok) return setError(body.error ?? 'That did not go through.');
    setThread(body.thread ?? thread);
    if (message) setMessages((m) => [...m, { id: `local-${Date.now()}`, who: 'founder', text: message, at: new Date().toISOString() }]);
    setText('');
  }

  const waiting = !!thread && (messages.length === 0 || messages.at(-1)?.who === 'founder');

  if (!thread)
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 rounded-2xl border border-black/10 bg-white/80 p-6 text-center">
        <p className="text-sm text-zinc-600">Happy with where the agents took it? Hand it to an engineer who has read everything they found.</p>
        <button onClick={() => send('')} disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 px-6 py-3 text-base font-semibold text-white shadow-lg transition hover:bg-zinc-800 disabled:opacity-50">
          <Hammer className="size-4" />
          {busy ? 'Assigning…' : 'Build'}
        </button>
        {error && <p className="text-xs text-rose-700">{error}</p>}
      </div>
    );

  return (
    <section className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-black/10 bg-white shadow-[0_10px_30px_-15px_rgba(0,0,0,0.3)]">
      <header className="flex items-center justify-between border-b px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-full bg-sky-100 text-sky-800">
            <Hammer className="size-3.5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-zinc-900">engineer-1</p>
            <p className="text-[11px] text-zinc-500">Assigned to build this. Has read every agent finding and your answers.</p>
          </div>
        </div>
      </header>
      <div className="max-h-[420px] space-y-3 overflow-y-auto px-5 py-4">
        <AnimatePresence initial={false}>
          {messages.map((m) => (
            <motion.div
              key={m.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn('max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line', m.who === 'founder' ? 'ml-auto rounded-br-sm bg-zinc-900 text-white' : 'rounded-bl-sm bg-sky-50 text-zinc-800')}
            >
              {m.text}
            </motion.div>
          ))}
        </AnimatePresence>
        {waiting && (
          <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm bg-sky-50 px-4 py-3">
            {[0, 1, 2].map((i) => (
              <span key={i} className="size-1.5 animate-bounce rounded-full bg-sky-500" style={{ animationDelay: `${i * 0.15}s` }} />
            ))}
            <span className="ml-2 text-xs text-sky-700">engineer-1 is reading the agents&apos; findings</span>
          </div>
        )}
        <div ref={end} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) send(text.trim());
        }}
        className="flex items-end gap-2 border-t p-3"
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          rows={1}
          placeholder="Ask the engineer anything, or tell it what to build first"
          className="max-h-32 min-h-10 flex-1 resize-none rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-zinc-400"
        />
        <button type="submit" disabled={busy || !text.trim()} className="rounded-xl bg-zinc-900 p-2.5 text-white disabled:opacity-40" aria-label="Send">
          <Send className="size-4" />
        </button>
      </form>
      {error && <p className="px-4 pb-3 text-xs text-rose-700">{error}</p>}
    </section>
  );
}
