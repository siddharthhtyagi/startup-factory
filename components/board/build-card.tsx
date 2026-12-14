import { Download, ExternalLink, Hammer, Loader2, Play } from 'lucide-react';
import { STAGES } from '@/lib/board/stages';
import { buildOf, tryUrl } from '@/lib/dashboard/build-files';
import type { Note } from '@/lib/dashboard/notes';
import { BuildPanel } from './build-panel';
import { buildPage } from '@/lib/dashboard/build-page';

const REPO = 'siddharthhtyagi/startup-factory';

/** #76 the first version, up top: building live, ready to try in place, or stuck and needing you */
export async function BuildCard({ notes }: { notes: Note[] }) {
  const note = notes.filter((n) => n.capability === 'idea-build').at(-1);
  if (!note) return null;
  const build = note.result ? buildOf(note.result) : null;

  if (note.state === 'completed' && build) {
    const page = await buildPage(build);
    const tests = note.result!.match(/(\d+) passed, (\d+) failed/);
    return (
      <section className="mx-auto max-w-4xl overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-[0_10px_30px_-15px_rgba(0,0,0,0.3)]">
        <header className="flex flex-wrap items-center gap-3 border-b border-emerald-100 bg-emerald-50 px-5 py-4">
          <span className="flex size-9 items-center justify-center rounded-full bg-emerald-600 text-white">
            <Play className="size-4" />
          </span>
          <div className="mr-auto">
            <h2 className="font-semibold text-zinc-900">The first version is ready. Try it below.</h2>
            <p className="text-xs text-emerald-900/70">
              {note.agent ?? 'engineer-1'} wrote it from the plan
              {tests ? ` · tests passed in a Vercel Sandbox: ${tests[1]} passed, ${tests[2]} failed` : ''}
            </p>
          </div>
          <a href={tryUrl(build)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800">
            <ExternalLink className="size-3.5" />
            Open full screen
          </a>
          <a href={`https://github.com/${REPO}/archive/refs/heads/${build.branch}.zip`} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-50">
            <Download className="size-3.5" />
            Download code
          </a>
        </header>
        {page ? (
          <iframe srcDoc={page} title="The app the agents built" sandbox="allow-scripts allow-forms allow-modals" className="h-[520px] w-full bg-white" />
        ) : (
          <p className="p-5 text-sm text-zinc-600">Could not load the page from GitHub just now. Use Open full screen.</p>
        )}
        <div className="border-t p-4">
          <BuildPanel result={note.result!} />
        </div>
      </section>
    );
  }

  if (note.state === 'claimed' || note.state === 'ready') {
    const steps = STAGES['idea-build'] ?? [];
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-sky-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-sky-100 text-sky-800">
            {note.state === 'claimed' ? <Loader2 className="size-4 animate-spin" /> : <Hammer className="size-4" />}
          </span>
          <div>
            <h2 className="font-semibold text-zinc-900">{note.state === 'claimed' ? `${note.agent ?? 'engineer-1'} is building the first version` : 'The build is next in line'}</h2>
            <p className="text-xs text-zinc-500">When its tests pass in a Vercel Sandbox, you can try the app right here.</p>
          </div>
        </div>
        <ol className="mt-4 flex flex-wrap gap-2 text-xs text-zinc-600">
          {steps.map((s, i) => (
            <li key={s} className="rounded-full bg-zinc-100 px-2.5 py-1">
              {i + 1}. {s}
            </li>
          ))}
        </ol>
      </section>
    );
  }

  if (note.state === 'blocked' || note.state === 'failed')
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
        <h2 className="font-semibold">The build needs you</h2>
        <p className="mt-1">It did not pass its own tests, so nothing was marked done. Open the build note in Needs you to see why.</p>
      </section>
    );
  return null;
}
