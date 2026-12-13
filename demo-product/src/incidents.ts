export type Severity = 'low' | 'medium' | 'high';

/** Who marked an incident reviewed, and when. */
export interface Review {
  by: string;
  at: string; // ISO 8601
}

export interface Incident {
  id: string;
  store: string;
  summary: string;
  severity: Severity;
  reportedAt: string; // ISO 8601
  reviewed: boolean;
  review?: Review;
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

/**
 * Mark one incident reviewed. Returns a new array; input is not mutated.
 * Pass `review` to record who reviewed it; `at` defaults to now.
 * An incident that already has a review record keeps the original one.
 */
export function markReviewed(
  incidents: Incident[],
  id: string,
  review?: { by: string; at?: string },
): Incident[] {
  if (!incidents.some((i) => i.id === id)) throw new Error(`unknown incident ${id}`);
  if (review && !review.by.trim()) throw new Error('reviewer name is required');
  return incidents.map((i) => {
    if (i.id !== id) return i;
    if (i.review || !review) return { ...i, reviewed: true };
    return { ...i, reviewed: true, review: { by: review.by.trim(), at: review.at ?? new Date().toISOString() } };
  });
}

export interface FilterOptions {
  /** Keep only incidents with this review state. */
  reviewed?: boolean;
  /** Keep only incidents for this store (e.g. a district manager drilling into one store). */
  store?: string;
}

/** Filter incidents by review state and/or store. Returns a new array; input is not mutated. */
export function filterIncidents(incidents: Incident[], opts: FilterOptions = {}): Incident[] {
  return incidents.filter(
    (i) =>
      (opts.reviewed === undefined || i.reviewed === opts.reviewed) &&
      (opts.store === undefined || i.store === opts.store),
  );
}

/** Number of incidents with no review status. */
export function countUnreviewed(incidents: Incident[]): number {
  return incidents.filter((i) => !i.reviewed).length;
}

export interface IncidentListView {
  incidents: Incident[];
  /** Unreviewed incidents in scope (store, if given), regardless of the filter toggle. */
  unreviewedCount: number;
}

/**
 * Data for the incident list screen, shared by desktop and mobile layouts.
 * `unreviewedOnly` is the 'Unreviewed only' toggle.
 */
export function incidentListView(
  incidents: Incident[],
  opts: { unreviewedOnly?: boolean; store?: string } = {},
): IncidentListView {
  const inScope = filterIncidents(incidents, { store: opts.store });
  const shown = opts.unreviewedOnly ? filterIncidents(inScope, { reviewed: false }) : inScope;
  return { incidents: listIncidents(shown), unreviewedCount: countUnreviewed(inScope) };
}

/** Human-readable review status, e.g. "Reviewed by Dana at 2026-12-07T10:00:00Z". */
export function reviewStatus(incident: Incident): string {
  if (!incident.reviewed) return 'Unreviewed';
  if (!incident.review) return 'Reviewed';
  return `Reviewed by ${incident.review.by} at ${incident.review.at}`;
}

/** Plain-text rendering for a CLI or log. */
export function renderIncidents(incidents: Incident[]): string {
  return incidents
    .map(
      (i) =>
        `${i.reviewed ? '[x]' : '[ ]'} ${i.id} ${i.severity.toUpperCase().padEnd(6)} ${i.store} - ${i.summary}` +
        (i.reviewed ? ` (${reviewStatus(i)})` : ''),
    )
    .join('\n');
}

/**
 * Minimal key-value storage. In production this is backed by a shared server-side
 * store so reviews survive reloads and are visible on every device.
 */
export interface KeyValueBackend {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string): Promise<void>;
}

/** In-memory backend, useful for tests and local demos. */
export function memoryBackend(): KeyValueBackend {
  const data = new Map<string, string>();
  return {
    async get(key) {
      return data.get(key);
    },
    async set(key, value) {
      data.set(key, value);
    },
  };
}

const REVIEWS_KEY = 'incident-reviews';

export interface ReviewStore {
  /** All saved reviews, keyed by incident id. */
  load(): Promise<Record<string, Review>>;
  /** Persist a review. An existing review for the same incident is kept. */
  markReviewed(incidentId: string, review: { by: string; at?: string }): Promise<Review>;
  /** Load saved reviews and merge them into an incident list. */
  apply(incidents: Incident[]): Promise<Incident[]>;
}

export function createReviewStore(backend: KeyValueBackend): ReviewStore {
  const load = async (): Promise<Record<string, Review>> => {
    const raw = await backend.get(REVIEWS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Review>) : {};
  };
  return {
    load,
    async markReviewed(incidentId, review) {
      const by = review.by.trim();
      if (!by) throw new Error('reviewer name is required');
      const reviews = await load();
      const saved = reviews[incidentId] ?? { by, at: review.at ?? new Date().toISOString() };
      reviews[incidentId] = saved;
      await backend.set(REVIEWS_KEY, JSON.stringify(reviews));
      return saved;
    },
    async apply(incidents) {
      return applyReviews(incidents, await load());
    },
  };
}

/** Merge saved reviews into incidents. Returns a new array; input is not mutated. */
export function applyReviews(incidents: Incident[], reviews: Record<string, Review>): Incident[] {
  return incidents.map((i) => {
    const review = i.review ?? reviews[i.id];
    return review ? { ...i, reviewed: true, review } : i;
  });
}
