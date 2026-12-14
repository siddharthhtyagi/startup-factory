import { cookies } from 'next/headers';
import Link from 'next/link';
import { Suspense } from 'react';
import { connection } from 'next/server';
import { NoteGrid } from '@/components/board/note-grid';
import { readBoard } from '@/lib/dashboard/board-read';
import { doneByIdea } from '@/lib/dashboard/notes';
import { IdeaLink } from '@/components/dashboard/idea-nav';
import { BackLink } from './back-link';
import { onlyMine, parseProjects, PROJECTS_COOKIE } from '@/lib/visitor';

type Search = Promise<{ idea?: string }>;

const logoClass = 'font-[family-name:var(--font-hand)] text-2xl text-zinc-500 hover:text-zinc-900';
const backClass = 'rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white';

export default function DonePage({ searchParams }: { searchParams: Search }) {
  return (
    <main className="min-h-screen bg-[#f4f1ea] bg-[radial-gradient(rgba(0,0,0,0.07)_1px,transparent_1px)] bg-[size:18px_18px]">
      <div className="mx-auto w-full max-w-7xl px-6 py-10">
        <nav className="flex items-center justify-between">
          <Suspense fallback={<Link href="/" className={logoClass}>Startup Factory</Link>}>
            <IdeaLink href="/" className={logoClass}>
              Startup Factory
            </IdeaLink>
          </Suspense>
          <Suspense fallback={<Link href="/" className={backClass}>Validate an idea</Link>}>
            <BackLink />
          </Suspense>
        </nav>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight text-zinc-900">Tasks done</h1>
        <p className="mt-1 text-zinc-600">Everything the agents finished on the ideas you pitched from this browser. Click a note to see each step and the result.</p>
        <Suspense fallback={<p className="mt-10 text-sm text-zinc-500">Reading the Board…</p>}>
          <Done searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Done({ searchParams }: { searchParams: Search }) {
  await connection();
  const open = (await searchParams).idea;
  let groups: ReturnType<typeof doneByIdea> = [];
  let error: string | null = null;
  try {
    // the founder's open idea comes first
    groups = doneByIdea(await readBoard()).sort((a, b) => Number(b.ref === open) - Number(a.ref === open));
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  if (error) return <p className="mt-8 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">Could not read the Board: {error}</p>;
  // each browser lists only its own ideas (cookie), the demo run and an idea opened by url.
  // a view filter, not access control: /?idea=<ref> still opens any idea.
  const projects = parseProjects((await cookies()).get(PROJECTS_COOKIE)?.value);
  const demoRef = process.env.SF_DEMO_REF?.trim();
  groups = onlyMine(groups, projects, [open, demoRef]);
  const none = !groups.some((g) => g.ref !== demoRef);
  return (
    <div className="mt-10 space-y-14">
      {none && (
        <p className="rounded-xl border border-black/5 bg-white/80 p-5 text-zinc-700">
          Nothing finished on your ideas yet.{' '}
          <Link href="/" className="font-medium text-zinc-900 underline underline-offset-2">
            Validate an idea
          </Link>
          {demoRef && (
            <>
              {' '}or{' '}
              <Link href={`/?idea=${encodeURIComponent(demoRef)}`} className="font-medium text-zinc-900 underline underline-offset-2">
                see a completed run →
              </Link>
            </>
          )}
        </p>
      )}
      {groups.map((g) => (
        <section key={g.ref}>
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-black/10 pb-3">
            <h2 className="font-[family-name:var(--font-hand)] text-3xl leading-tight text-zinc-900">{g.idea}</h2>
            <Link href={`/?idea=${g.ref}`} className="text-sm text-zinc-500 hover:text-zinc-900">
              {g.notes.length} done · open board
            </Link>
          </div>
          <NoteGrid notes={g.notes} />
        </section>
      ))}
    </div>
  );
}
