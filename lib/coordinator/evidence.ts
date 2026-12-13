// #50 Evidence independence, decided in code: two records from the same source or customer
// count as one, and SUPPORTED needs at least two independent sources.
import type { CritiqueVerdict, Evidence } from '../domain/schemas';

export const MIN_INDEPENDENT_SOURCES = 2;

/** Same site (URL host) or same named source counts once. */
export function sourceKey(source: string): string {
  const s = source.trim().toLowerCase();
  try {
    const u = new URL(s);
    if (u.hostname) return u.hostname.replace(/^www\./, '');
  } catch { /* not a URL */ }
  return s;
}

export const independentSources = (records: Evidence[]) => new Set(records.map((e) => sourceKey(e.source))).size;

/** A SUPPORTED verdict without enough independent supporting sources becomes NEEDS_MORE_EVIDENCE. */
export function enforceIndependence(verdict: CritiqueVerdict, supporting: Evidence[]): { verdict: CritiqueVerdict; note?: string } {
  const n = independentSources(supporting);
  if (verdict !== 'SUPPORTED' || n >= MIN_INDEPENDENT_SOURCES) return { verdict };
  return { verdict: 'NEEDS_MORE_EVIDENCE', note: `only ${n} independent source${n === 1 ? ' supports' : 's support'} it; SUPPORTED needs ${MIN_INDEPENDENT_SOURCES}` };
}
