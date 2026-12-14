import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { readBoard } from '@/lib/dashboard/board-read';
import { boardView } from '@/lib/dashboard/notes';
import { docsMarkdown, docsOf } from '@/lib/dashboard/docs';
import { Linked } from '@/components/board/linked';

type Search = Promise<{ idea?: string }>;

export default function DocsPage({ searchParams }: { searchParams: Search }) {
  return (
    <main className="min-h-screen bg-[#f4f1ea]">
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <Suspense fallback={<p className="text-sm text-zinc-500">Reading the Board…</p>}>
          <Docs searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Docs({ searchParams }: { searchParams: Search }) {
  const ref = (await searchParams).idea ?? null;
  await connection();
  if (!ref) return <p className="text-sm text-zinc-600">Open docs from an idea page.</p>;
  const view = boardView(await readBoard(), ref);
  const sections = docsOf(view.notes);
  const md = docsMarkdown(view.idea ?? ref, sections);
  return (
    <article>
      <nav className="flex items-center justify-between text-sm">
        <Link href={`/?idea=${encodeURIComponent(ref)}`} className="text-zinc-500 hover:text-zinc-900">
          ← Back to the board
        </Link>
        <a href={`data:text/markdown;charset=utf-8,${encodeURIComponent(md)}`} download={`${ref}-docs.md`} className="rounded-full border border-black/10 bg-white px-3 py-1.5 font-medium text-zinc-700 hover:bg-zinc-50">
          Download docs (.md)
        </a>
      </nav>
      <p className="mt-8 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">Docs</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">{view.idea ?? ref}</h1>
      {sections.length === 0 && <p className="mt-6 text-sm text-zinc-600">Nothing finished yet. Docs appear here as the agents complete their notes.</p>}
      <div className="mt-6 flex flex-wrap gap-2 text-sm">
        {sections.map((s) => (
          <a key={s.team} href={`#${s.team}`} className="rounded-full bg-white px-3 py-1 text-zinc-700 shadow-sm hover:bg-zinc-50">
            {s.label} · {s.docs.length}
          </a>
        ))}
      </div>
      {sections.map((s) => (
        <section key={s.team} id={s.team} className="mt-10">
          <h2 className="border-b border-black/10 pb-2 text-lg font-semibold text-zinc-900">{s.label}</h2>
          <p className="mt-1 text-sm text-zinc-500">{s.blurb}</p>
          {s.docs.map((d) => (
            <div key={d.id} className="mt-6 rounded-xl bg-white p-5 shadow-sm">
              <h3 className="font-semibold text-zinc-900">{d.title}</h3>
              {d.agent && <p className="text-xs text-zinc-400">by {d.agent}</p>}
              <p className="mt-3 text-sm leading-relaxed whitespace-pre-line break-words text-zinc-800">
                <Linked text={d.text} />
              </p>
            </div>
          ))}
        </section>
      ))}
    </article>
  );
}
