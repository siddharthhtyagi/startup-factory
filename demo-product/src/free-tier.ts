export const PLEDGE_DATE = '2026-12-13';

export interface FreeFeature {
  name: string;
  summary: string;
}

/** Free features pledged on PLEDGE_DATE never to be removed from the free tier. */
export const pledgedFreeFeatures: FreeFeature[] = [
  { name: 'Barcode scanning', summary: 'Scan a packaged food to log it' },
  { name: 'Food search', summary: 'Search the food database by name' },
  { name: 'Daily calorie target', summary: 'Set the calories you aim for each day' },
  { name: 'Daily calorie log', summary: 'Log meals and track today total' },
];

/** A feature as wired into a release; free: false means it is gated behind payment. */
export interface AppFeature {
  name: string;
  free: boolean;
}

/** The current release's feature table: every pledged feature free, plus one paid add-on. */
export const appFeatures: AppFeature[] = [
  ...pledgedFreeFeatures.map(({ name }) => ({ name, free: true })),
  { name: 'Meal plans', free: false },
];

/** One dated change to the free tier, shown on the public changelog. */
export interface ChangelogEntry {
  date: string; // YYYY-MM-DD
  change: string;
}

/** Public free-tier changelog; every change to the free tier is recorded here with a date. */
export const freeTierChangelog: ChangelogEntry[] = [
  { date: PLEDGE_DATE, change: 'Published the free-forever pledge: barcode scanning, food search, daily calorie target and daily calorie log are never removed from free' },
  { date: PLEDGE_DATE, change: 'Shipped Meal plans as a paid add-on; no pledged free feature changed' },
];

/** Pledged features a free account cannot use (gated behind payment, or missing from the table). */
export function pledgedFeaturesNotFree(features: AppFeature[]): string[] {
  return pledgedFreeFeatures
    .filter((p) => features.find((f) => f.name === p.name)?.free !== true)
    .map((p) => p.name);
}

/** Release gate: fails the build if a pledged feature is gated behind payment. */
export function checkPledgeGate(features: AppFeature[]): void {
  const gated = pledgedFeaturesNotFree(features);
  if (gated.length > 0) {
    throw new Error(`release check failed: pledged features gated behind payment: ${gated.join(', ')}`);
  }
}

export interface QaResult {
  passed: boolean;
  brokenPledgedFeatures: string[];
}

/** QA after a release: every pledged feature must still work for a free account. */
export function qaPledgedFeaturesForFreeAccount(features: AppFeature[]): QaResult {
  const brokenPledgedFeatures = pledgedFeaturesNotFree(features);
  return { passed: brokenPledgedFeatures.length === 0, brokenPledgedFeatures };
}

/** In-app notice shown to existing free users when a new paid feature ships. */
export function buildNewPaidFeatureNotice(featureName: string): string {
  return `New: ${featureName} is a paid add-on. No pledged free feature changed; everything pledged on ${PLEDGE_DATE} stays free.`;
}

/** Append one dated change to the changelog. Returns a new array; input is not mutated. */
export function recordFreeTierChange(entries: ChangelogEntry[], entry: ChangelogEntry): ChangelogEntry[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) {
    throw new Error(`changelog entry needs a YYYY-MM-DD date, got "${entry.date}"`);
  }
  if (!entry.change.trim()) throw new Error('changelog entry needs a change description');
  return [...entries, entry];
}

/** Tap counts from the Settings screen to the two pledge surfaces. */
export const tapsFromSettings = {
  inAppPledgeScreen: 1, // Settings -> Free forever
  pricingPage: 2, // Settings -> Free forever -> See pricing
} as const;

function renderPledgeBody(): string {
  return [
    `Never removed from free (pledged ${PLEDGE_DATE}):`,
    ...pledgedFreeFeatures.map((f) => `- ${f.name}: ${f.summary}`),
  ].join('\n');
}

/** The public pricing page. */
export function renderPricingPage(): string {
  return [
    'Pricing',
    '',
    'Free forever',
    renderPledgeBody(),
    '',
    'Paid add-ons',
    ...appFeatures.filter((f) => !f.free).map((f) => `- ${f.name}`),
  ].join('\n');
}

/** The in-app pledge screen, one tap from Settings. */
export function renderInAppPledgeScreen(): string {
  return ['Free forever', '', renderPledgeBody(), '', 'See pricing'].join('\n');
}

/** The public changelog page. */
export function renderFreeTierChangelog(entries: ChangelogEntry[] = freeTierChangelog): string {
  return ['Free tier changelog', '', ...entries.map((e) => `${e.date}: ${e.change}`)].join('\n');
}
