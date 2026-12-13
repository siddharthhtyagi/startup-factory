// evidence files are markdown with a small frontmatter; this turns one into what a person reads
export type Evidence = { id: string; who: string; segment: string | null; url: string | null; collected: string | null; synthetic: boolean; quote: string };

export function parseEvidence(id: string, text: string): Evidence {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const fm = Object.fromEntries((m?.[1] ?? '').split('\n').map((l) => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
  const source = fm.source ?? 'unknown source';
  const url = fm.url || (/^https?:\/\//.test(source) ? source : null);
  return {
    id,
    who: url ? new URL(url).hostname.replace(/^www\./, '') : source.replace(/-(\d+)$/, ' #$1').replace(/-/g, ' '),
    segment: fm.segment ?? null,
    url,
    collected: fm.collected ?? null,
    synthetic: fm.synthetic === 'true',
    quote: (m?.[2] ?? text).trim(),
  };
}
