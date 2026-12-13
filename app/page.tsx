import { Suspense } from 'react';
import { connection } from 'next/server';
import { Feed } from '@/components/dashboard/feed';
import { IdeaChat } from '@/components/dashboard/idea-chat';
import { TraceCard } from '@/components/dashboard/trace-card';
import { latestIdea } from '@/lib/dashboard/feed';
import { readBoard } from '@/lib/dashboard/board-read';
import { buildTraces, openDecisions, title, type BoardTask } from '@/lib/dashboard/trace';


async function load(): Promise<{ tasks: BoardTask[]; error?: string }> {
  await connection(); // always read the live board
  try {
    return { tasks: await readBoard() };
  } catch (error) {
    return { tasks: [], error: error instanceof Error ? error.message : String(error) };
  }
}

export default function Home() {
  return (
    <Suspense fallback={<p className="mx-auto w-full max-w-6xl px-6 py-10 text-sm text-zinc-500">Reading the Board…</p>}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const { tasks, error } = await load();
  const traces = buildTraces(tasks);
  const decisions = openDecisions(tasks);
  const feed = latestIdea(tasks);
  const supported = traces.filter((t) => t.verdict === 'SUPPORTED').length;
  const held = traces.filter((t) => t.status === 'HELD').length;
  const blocked = traces.filter((t) => t.status === 'BLOCKED_STALE').length;

  return (
    <main className="mx-auto w-full max-w-6xl px-6 py-10">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Startup Factory</h1>
          <p className="mt-1 max-w-xl text-sm text-zinc-600">
            Tell it your startup idea. Agents check the market for proof the problem is real, then build only what the evidence supports, and stop when the evidence changes.
          </p>
        </div>
        <dl className="flex gap-6 text-sm">
          {[
            ['Hypotheses', traces.length],
            ['Supported', supported],
            ['Held', held],
            ['Blocked', blocked],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-zinc-500">{k}</dt>
              <dd className="text-xl font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </header>

      {error && (
        <p className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Could not read the Board: {error}
        </p>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
        <section>
          <h2 className="text-sm font-semibold text-zinc-900">Validate an idea</h2>
          <p className="text-xs text-zinc-500">Customer development checks if the problem is real. Product development reads the code. They steer each other.</p>
          <div className="mt-4 space-y-4">
            <IdeaChat hasIdea={!!feed} />
            {feed && <Feed feed={feed} />}
          </div>
        </section>

        <section>
          <h2 className="text-sm font-semibold text-zinc-900">Trace</h2>
          <p className="text-xs text-zinc-500">Live from the Vercel Board, newest first.</p>
          <div className="mt-4 space-y-4">
            {traces.length ? traces.map((t, i) => <TraceCard key={`${t.id}-${t.version}-${i}`} trace={t} />) : !error && <p className="text-sm text-zinc-500">No runs yet. Start one with <code className="font-mono">npm run worker -- --seed</code>.</p>}
          </div>
        </section>
        </div>

        <aside className="space-y-8">
          <section>
            <h2 className="text-sm font-semibold text-zinc-900">Founder decisions</h2>
            <p className="text-xs text-zinc-500">Things the agents will not decide on their own.</p>
            <ul className="mt-4 space-y-3">
              {decisions.length ? (
                decisions.map((d) => (
                  <li key={d.id} className="rounded-lg border bg-white p-3 text-sm leading-snug text-zinc-700">
                    {d.text}
                    <span className="mt-1 block font-mono text-[11px] text-zinc-400">{d.state}</span>
                  </li>
                ))
              ) : (
                <li className="text-sm text-zinc-500">Nothing waiting on you.</li>
              )}
            </ul>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-zinc-900">Board activity</h2>
            <ul className="mt-3 space-y-1.5">
              {tasks
                .slice()
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                .slice(0, 12)
                .map((t) => (
                  <li key={t.id} className="flex gap-2 text-xs">
                    <span className="w-16 shrink-0 font-mono text-zinc-400">{t.state}</span>
                    <span className="line-clamp-1 text-zinc-600">
                      <span className="text-zinc-400">#{t.channel} </span>
                      {title(t.text)}
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        </aside>
      </div>
    </main>
  );
}
