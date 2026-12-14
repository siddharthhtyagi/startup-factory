import { ChevronDown, Download, ExternalLink, Loader2, Play } from 'lucide-react';
import { STAGES } from '@/lib/board/stages';
import { buildOf, tryUrl } from '@/lib/dashboard/build-files';
import { buildPage } from '@/lib/dashboard/build-page';
import type { Note } from '@/lib/dashboard/notes';
import { BuildPanel } from './build-panel';

const REPO = 'siddharthhtyagi/startup-factory';

/** #76 the first version as one slim bar under the idea: building, or ready to try. click to run it in place */
export async function BuildCard({ notes }: { notes: Note[] }) {
  const note = notes.filter((n) => n.capability === 'idea-build').at(-1);
  if (!note) return null;
  const build = note.result ? buildOf(note.result) : null;
  const bar = 'mx-auto max-w-2xl rounded-full border px-4 py-2 text-sm';

  if (note.state === 'completed' && build) {
    const page = await buildPage(build);
    const tests = note.result!.match(/(\d+) passed, (\d+) failed/);
    return (
      <details className="group mx-auto max-w-4xl">
        <summary className={`${bar} flex cursor-pointer list-none items-center gap-2 border-emerald-200 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 [&::-webkit-details-marker]:hidden`}>
          <span className="flex size-6 items-center justify-center rounded-full bg-emerald-600 text-white">
            <Play className="size-3" />
          </span>
          <span className="font-medium">First version ready</span>
          {tests && <span className="text-xs text-emerald-900/70">· {tests[1]} tests passed in a Vercel Sandbox</span>}
          <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 text-xs font-medium text-white">
            <span className="group-open:hidden">Try it</span>
            <span className="hidden group-open:inline">Hide</span>
            <ChevronDown className="size-3.5 transition group-open:rotate-180" />
          </span>
        </summary>
        <div className="mt-3 overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-[0_10px_30px_-15px_rgba(0,0,0,0.3)]">
          <div className="flex flex-wrap items-center gap-2 border-b border-emerald-100 bg-emerald-50/60 px-4 py-2 text-xs text-emerald-900/80">
            <span className="mr-auto">{note.agent ?? 'engineer-1'} wrote it from the plan. It runs here sandboxed.</span>
            <a href={tryUrl(build)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-white px-2.5 py-1 font-medium hover:bg-emerald-50">
              <ExternalLink className="size-3" /> Full screen
            </a>
            <a href={`https://github.com/${REPO}/archive/refs/heads/${build.branch}.zip`} className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-white px-2.5 py-1 font-medium hover:bg-emerald-50">
              <Download className="size-3" /> Download code
            </a>
          </div>
          {page ? (
            <iframe srcDoc={page} title="The app the agents built" sandbox="allow-scripts allow-forms allow-modals" className="h-[520px] w-full bg-white" />
          ) : (
            <p className="p-5 text-sm text-zinc-600">Could not load the page from GitHub just now. Use Full screen.</p>
          )}
          <div className="border-t p-4">
            <BuildPanel result={note.result!} />
          </div>
        </div>
      </details>
    );
  }

  if (note.state === 'claimed' || note.state === 'ready') {
    const steps = STAGES['idea-build'] ?? [];
    return (
      <div className={`${bar} flex items-center gap-2 border-sky-200 bg-sky-50 text-sky-950`}>
        <Loader2 className={`size-4 ${note.state === 'claimed' ? 'animate-spin' : ''}`} />
        <span className="font-medium">{note.state === 'claimed' ? `${note.agent ?? 'engineer-1'} is building the first version` : 'The first version is next in line'}</span>
        <span className="ml-auto text-xs text-sky-900/70">{steps.length} steps · ends with tests in a Vercel Sandbox</span>
      </div>
    );
  }

  if (note.state === 'blocked' || note.state === 'failed')
    return <div className={`${bar} border-amber-300 bg-amber-50 text-amber-900`}>The build did not pass its own tests. Open its note in Needs you to see why.</div>;
  return null;
}
