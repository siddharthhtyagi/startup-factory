export type Severity = 'low' | 'medium' | 'high';

export interface Incident {
  id: string;
  store: string;
  summary: string;
  severity: Severity;
  reportedAt: string; // ISO 8601
  reviewed: boolean;
}

export const sampleIncidents: Incident[] = [
  { id: 'INC-101', store: 'Oakland #12', summary: 'Self-checkout scale drift', severity: 'medium', reportedAt: '2026-12-01T09:14:00Z', reviewed: true },
  { id: 'INC-102', store: 'Fremont #3', summary: 'Repeated void on high-value item', severity: 'high', reportedAt: '2026-12-02T16:40:00Z', reviewed: false },
  { id: 'INC-103', store: 'San Jose #7', summary: 'Cooler temperature alarm', severity: 'high', reportedAt: '2026-12-03T05:02:00Z', reviewed: false },
  { id: 'INC-104', store: 'Oakland #12', summary: 'Price mismatch at shelf vs POS', severity: 'low', reportedAt: '2026-12-04T11:25:00Z', reviewed: true },
  { id: 'INC-105', store: 'Berkeley #1', summary: 'Gift card activation spike', severity: 'medium', reportedAt: '2026-12-05T19:58:00Z', reviewed: false },
  { id: 'INC-106', store: 'Fremont #3', summary: 'Door sensor offline', severity: 'low', reportedAt: '2026-12-06T07:33:00Z', reviewed: true },
];

/** All incidents, newest first. */
export function listIncidents(incidents: Incident[] = sampleIncidents): Incident[] {
  return [...incidents].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
}

/** Mark one incident reviewed. Returns a new array; input is not mutated. */
export function markReviewed(incidents: Incident[], id: string): Incident[] {
  if (!incidents.some((i) => i.id === id)) throw new Error(`unknown incident ${id}`);
  return incidents.map((i) => (i.id === id ? { ...i, reviewed: true } : i));
}

/** Incidents whose reviewed flag matches. Returns a new array; input is not mutated. */
export function filterIncidents(incidents: Incident[], { reviewed }: { reviewed: boolean }): Incident[] {
  return incidents.filter((i) => i.reviewed === reviewed);
}

/** Plain-text rendering for a CLI or log. */
export function renderIncidents(incidents: Incident[]): string {
  return incidents
    .map((i) => `${i.reviewed ? '[x]' : '[ ]'} ${i.id} ${i.severity.toUpperCase().padEnd(6)} ${i.store} - ${i.summary}`)
    .join('\n');
}
