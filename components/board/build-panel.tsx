'use client';

import { Download, FileCode, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { buildOf, tryUrl } from '@/lib/dashboard/build-files';

/** #76 a finished build: try the app it made, browse its files, or download the code */
export function BuildPanel({ result }: { result: string }) {
  const build = buildOf(result);
  const [files, setFiles] = useState<string[] | null>(null);
  const [repo, setRepo] = useState<string | null>(null);

  useEffect(() => {
    if (!build) return;
    fetch(`/api/build-files?branch=${encodeURIComponent(build.branch)}&dir=${encodeURIComponent(build.dir)}`)
      .then((r) => r.json())
      .then((d: { files?: string[]; repo?: string }) => {
        setFiles(d.files ?? []);
        setRepo(d.repo ?? null);
      })
      .catch(() => setFiles([]));
  }, [build?.branch, build?.dir]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!build) return null;
  const hasPage = !files || files.includes('index.html');
  return (
    <section className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
      <h3 className="text-xs font-semibold tracking-wider text-emerald-800 uppercase">What it built</h3>
      <div className="flex flex-wrap gap-2">
        {hasPage && (
          <a href={tryUrl(build)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800">
            <Play className="size-3.5" />
            Try it
          </a>
        )}
        {repo && (
          <a href={`https://github.com/${repo}/archive/refs/heads/${build.branch}.zip`} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-900 hover:bg-emerald-50">
            <Download className="size-3.5" />
            Download code (.zip)
          </a>
        )}
      </div>
      {files && files.length > 0 && (
        <div>
          <p className="mb-1 text-xs text-emerald-900/70">
            {files.length} files in <span className="font-mono">{build.dir}</span>
          </p>
          <ul className="max-h-48 space-y-0.5 overflow-y-auto">
            {files.map((f) => (
              <li key={f}>
                <a
                  href={repo ? `https://github.com/${repo}/blob/${build.branch}/${build.dir}${f}` : '#'}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-w-0 items-center gap-1.5 rounded px-1 py-0.5 font-mono text-[11px] text-zinc-700 hover:bg-white"
                >
                  <FileCode className="size-3 shrink-0 text-emerald-700/60" />
                  <span className="truncate">{f}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
