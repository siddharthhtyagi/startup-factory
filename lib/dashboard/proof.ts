// #54 proof of work: what an agent actually looked at and changed, pulled from its step log, so the founder
// can check the research (queries, the sites it opened) and the build (files read and written, the diff)
export type Proof = { searches: string[]; sources: string[]; read: string[]; wrote: string[]; compare: string | null };

const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];
/** older steps logged an agent's script instead of its query: never show code to the founder */
export const looksLikeCode = (s: string) => /\b(await|const|let|function|return)\b|=>|tools\.|[{};]|select:/.test(s);

export function proofOf(steps: string[], result = ''): Proof {
  const lines = steps.map((s) => s.replace(/^▸\s*/, '').trim());
  const after = (prefix: RegExp) => lines.map((l) => l.match(prefix)?.[1]?.trim() ?? '');
  const urls = (text: string) => text.match(/https?:\/\/[^\s"'<>)\]]+/g)?.map((u) => u.replace(/[.,;]+$/, '')) ?? [];
  const all = [...lines, result].flatMap(urls);
  return {
    searches: uniq(after(/^Searching the web: (.+)$/).flatMap((q) => q.split(' · ')).map((q) => q.replace(/…$/, '').trim())).filter((q) => !looksLikeCode(q)),
    sources: uniq([...after(/^(?:Found|Reading): (https?:\/\/\S+)$/), ...urls(result)]).filter((u) => !u.includes('github.com/') || !u.includes('/compare/')),
    read: uniq(after(/^(?:Reading file|Searching code|Listing folder|Finding files): (.+)$/)),
    wrote: uniq(after(/^wrote (.+)$/)),
    compare: all.find((u) => /github\.com\/.+\/compare\//.test(u)) ?? null,
  };
}

export const hasProof = (p: Proof) => p.searches.length + p.sources.length + p.read.length + p.wrote.length > 0 || !!p.compare;

/** "reddit.com" and the rest of the path, for a readable link */
export function linkParts(url: string): { host: string; path: string } {
  try {
    const u = new URL(url);
    return { host: u.hostname.replace(/^www\./, ''), path: decodeURIComponent(u.pathname + u.search).replace(/\/$/, '') };
  } catch {
    return { host: url, path: '' };
  }
}

// #54 one live progress line, read the way a founder would: the real query, or the site being read. never code
export type LiveLine = { kind: 'search'; queries: string[] } | { kind: 'read' | 'found'; url: string } | { kind: 'text'; text: string };
export function liveLine(step: string): LiveLine | null {
  const line = step.replace(/^▸\s*/, '').trim();
  if (looksLikeCode(line)) return null;
  const q = line.match(/^Searching the web: (.+)$/)?.[1];
  if (q) {
    const queries = q.split(' · ').map((s) => s.replace(/…$/, '').trim()).filter((s) => s && !looksLikeCode(s));
    return queries.length ? { kind: 'search', queries } : { kind: 'text', text: 'Searching the web' };
  }
  const u = line.match(/^(Reading|Found): (https?:\/\/\S+)$/);
  if (u) return { kind: u[1] === 'Reading' ? 'read' : 'found', url: u[2] };
  return { kind: 'text', text: line };
}

/** the last few distinct lines of a stage, so a script and its inner searches do not repeat the same query */
export function liveLines(details: string[], n = 4): LiveLine[] {
  const seen = new Set<string>();
  const out: LiveLine[] = [];
  for (const d of details) {
    const l = liveLine(d);
    if (!l) continue;
    const key = l.kind === 'search' ? `s:${l.queries.join('|')}` : l.kind === 'text' ? `t:${l.text}` : `u:${l.url}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(l);
  }
  return out.slice(-n);
}
