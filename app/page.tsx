import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { IdeaChat } from '@/components/dashboard/idea-chat';
import { ideaChatEnabled, passcodeRequired } from '@/lib/idea-gate';
import { TaskBoard } from '@/components/board/task-board';
import { BuildChat } from '@/components/board/build-chat';
import { AutoRefresh } from '@/components/board/auto-refresh';
import { BuildCard } from '@/components/board/build-card';
import { FileText, Plus } from 'lucide-react';
import { cookies } from 'next/headers';
import { parseProjects, PROJECTS_COOKIE, type Project } from '@/lib/visitor';
import { IdeaLink } from '@/components/dashboard/idea-nav';
import { withIdea } from '@/lib/dashboard/idea-href';
import { readBoard } from '@/lib/dashboard/board-read';
import { previewTasks } from '@/lib/dashboard/preview';
import { readEvidence } from '@/lib/dashboard/evidence-read';
import { EvidenceProvider } from '@/components/board/evidence-context';
import { boardView, type BoardTask } from '@/lib/dashboard/notes';

type Search = Promise<{ idea?: string; preview?: string }>;

export default function Home({ searchParams }: { searchParams: Search }) {
  return (
    <main className="min-h-screen bg-[#f4f1ea] bg-[radial-gradient(rgba(0,0,0,0.07)_1px,transparent_1px)] bg-[size:18px_18px]">
      <div className="mx-auto w-full max-w-7xl px-6 py-8">
        <nav className="flex items-center justify-between">
          <Link href="/" className="font-[family-name:var(--font-hand)] text-2xl text-zinc-500 hover:text-zinc-900">
            Startup Factory
          </Link>
          <Suspense fallback={<Link href="/done" className={doneClass}>Tasks done</Link>}>
            <IdeaLink href="/done" className={doneClass}>
              Tasks done
            </IdeaLink>
          </Suspense>
        </nav>
        <Suspense fallback={<Hero />}>
          <Page searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

const doneClass = 'rounded-full border border-black/10 bg-white/70 px-4 py-2 text-sm font-medium text-zinc-700 backdrop-blur hover:bg-white';

function Hero({ compact = false, hasIdea = false, projects = [] }: { compact?: boolean; hasIdea?: boolean; projects?: Project[] }) {
  return (
    <section className={compact ? 'mx-auto mt-8 max-w-2xl text-center' : 'mx-auto flex min-h-[78vh] max-w-2xl flex-col justify-center text-center'}>
      <h1 className={compact ? 'text-2xl font-semibold tracking-tight text-zinc-900' : 'text-4xl font-semibold tracking-tight text-zinc-900 sm:text-5xl'}>
        Make your idea worth building.
      </h1>
      {!compact && (
        <p className="mx-auto mt-4 max-w-md text-zinc-600">
          Pitch it. Agents research it, argue why it could fail, and build only what customers actually need.
        </p>
      )}
      <div className={compact ? 'mt-4 text-left' : 'mt-8 text-left'}>
        <IdeaChat hasIdea={hasIdea} enabled={ideaChatEnabled()} needsPasscode={passcodeRequired()} />
      </div>
      {!compact && <DemoLinks />}
      {projects.length > 0 && (
        <div className="mt-8 text-left">
          <p className="mb-2 text-xs font-semibold tracking-wider text-zinc-500 uppercase">Your projects</p>
          <ul className="space-y-2">
            {projects.map((p) => (
              <li key={p.ref}>
                <Link
                  href={`/?idea=${encodeURIComponent(p.ref)}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-black/5 bg-white/80 px-4 py-3 text-sm text-zinc-800 transition hover:border-zinc-300 hover:bg-white"
                >
                  <span className="truncate">{p.title}</span>
                  <span className="shrink-0 text-xs text-zinc-400">{new Date(p.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

// #81 judges need a finished run in under a minute; /done lists only this browser's ideas
function DemoLinks() {
  const demoRef = process.env.SF_DEMO_REF?.trim();
  return (
    <p className="mt-3 text-center text-xs text-zinc-500">
      Your ideas are listed only in this browser; anyone with an idea's link can open it.
      {demoRef && (
        <>
          {' '}
          <Link href={`/?idea=${encodeURIComponent(demoRef)}`} className="font-medium text-zinc-800 underline underline-offset-2 hover:text-zinc-950">
            See a completed run →
          </Link>
        </>
      )}
    </p>
  );
}

async function Page({ searchParams }: { searchParams: Search }) {
  // the board shows the idea named in the url, so every visit starts clean
  const ref = (await searchParams).idea ?? null;
  if (!ref) return <Hero projects={parseProjects((await cookies()).get(PROJECTS_COOKIE)?.value)} />;
  await connection();
  let tasks: BoardTask[] = [];
  let error: string | null = null;
  const preview = Number((await searchParams).preview ?? 0);
  if (preview > 0) tasks = previewTasks(preview, ref);
  else
    try {
      tasks = await readBoard();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
  const view = boardView(tasks, ref);
  const evidence = await readEvidence();
  const done = view.notes.filter((n) => n.column === 'done').length;

  return (
    <div className="mt-8 space-y-8 pb-20">
      <AutoRefresh />
      {preview > 0 && (
        <p className="mx-auto max-w-2xl rounded-lg border border-sky-200 bg-sky-50 p-3 text-center text-sm text-sky-900">
          Preview: {preview} made-up notes to show how the board holds up at scale. Nothing here is on the Board.
        </p>
      )}
      {error && <p className="mx-auto max-w-2xl rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Could not read the Board: {error}</p>}
      {view.idea && (
        <div className="relative mx-auto max-w-2xl rotate-[-0.4deg] rounded-[3px] bg-white p-5 text-center shadow-[0_8px_20px_-10px_rgba(0,0,0,0.35)]">
          <span aria-hidden className="absolute -top-2.5 left-1/2 h-5 w-20 -translate-x-1/2 rotate-[3deg] bg-amber-100/80" />
          <p className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">The idea</p>
          <p className="mt-1 font-[family-name:var(--font-hand)] text-2xl leading-snug text-zinc-900">{view.idea}</p>
          <p className="mt-2 text-xs text-zinc-500">
            {done} task{done === 1 ? '' : 's'} done ·{' '}
            <Link href={withIdea('/done', ref)} className="underline-offset-2 hover:underline">
              see them
            </Link>
          </p>
          <Link href="/" className="mt-3 inline-flex items-center gap-1 rounded-full border border-black/10 px-3 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-50">
            <Plus className="size-3" />
            New idea
          </Link>
          <Link href={`/docs?idea=${encodeURIComponent(ref)}`} className="mt-3 ml-2 inline-flex items-center gap-1 rounded-full border border-black/10 px-3 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-50">
            <FileText className="size-3" />
            Docs
          </Link>
        </div>
      )}
      <BuildCard notes={view.notes} />
      {view.idea && <BuildChat ideaRef={ref} idea={view.idea} />}
      <EvidenceProvider evidence={evidence}>
        <TaskBoard view={view} />
      </EvidenceProvider>
    </div>
  );
}
