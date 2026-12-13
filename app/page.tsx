import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { IdeaChat } from '@/components/dashboard/idea-chat';
import { TaskBoard } from '@/components/board/task-board';
import { readBoard } from '@/lib/dashboard/board-read';
import { boardView, type BoardTask } from '@/lib/dashboard/notes';

async function load(): Promise<{ tasks: BoardTask[]; error?: string }> {
  await connection(); // always read the live board
  try {
    return { tasks: await readBoard() };
  } catch (error) {
    return { tasks: [], error: error instanceof Error ? error.message : String(error) };
  }
}

export default function Home({ searchParams }: { searchParams: Promise<{ idea?: string }> }) {
  return (
    <main className="min-h-screen bg-[#f4f1ea] bg-[radial-gradient(rgba(0,0,0,0.07)_1px,transparent_1px)] bg-[size:18px_18px]">
      <div className="mx-auto w-full max-w-7xl px-6 py-10">
        <header className="max-w-3xl">
          <p className="font-[family-name:var(--font-hand)] text-2xl text-zinc-500">Startup Factory</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">Is your idea worth building?</h1>
          <p className="mt-2 text-zinc-600">
            Pitch it below. Customer dev agents dig through competitors, reviews and social posts. Product dev agents read the code and build only what the
            evidence supports. Every task is a sticky note on the Vercel Board.
          </p>
        </header>
        <Suspense fallback={<p className="mt-10 text-sm text-zinc-500">Reading the Board…</p>}>
          <Board searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Board({ searchParams }: { searchParams: Promise<{ idea?: string }> }) {
  // the board shows the idea named in the url, so every visit starts clean
  const ref = (await searchParams).idea ?? null;
  const { tasks, error } = ref ? await load() : { tasks: [] as BoardTask[], error: undefined };
  const view = boardView(tasks, ref);
  return (
    <div className="mt-8 space-y-8">
      <div className="max-w-3xl">
        <IdeaChat hasIdea={!!ref} />
      </div>
      {error && <p className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Could not read the Board: {error}</p>}
      {view.idea && (
        <div className="relative max-w-3xl rotate-[-0.4deg] rounded-[3px] bg-white p-5 shadow-[0_8px_20px_-10px_rgba(0,0,0,0.35)]">
          <span aria-hidden className="absolute -top-2.5 left-8 h-5 w-20 rotate-[3deg] bg-amber-100/80" />
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">The idea</p>
            <Link href="/" className="text-xs text-zinc-500 underline-offset-2 hover:underline">
              New idea
            </Link>
          </div>
          <p className="mt-1 font-[family-name:var(--font-hand)] text-2xl leading-snug text-zinc-900">{view.idea}</p>
        </div>
      )}
      {ref && <TaskBoard view={view} />}
    </div>
  );
}
