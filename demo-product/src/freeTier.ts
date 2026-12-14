export type Tier = 'free' | 'paid';
export type Plan = 'free' | 'paid';

export interface Feature {
  id: string;
  name: string;
  tier: Tier;
}

export interface Pledge {
  title: string;
  date: string; // ISO 8601 date the pledge was made
  featureIds: string[];
}

export interface FreeTierChange {
  date: string; // ISO 8601
  featureId: string;
  change: 'added' | 'removed' | 'changed';
  note: string;
}

export const features: Feature[] = [
  { id: 'barcode-scan', name: 'Barcode scanning', tier: 'free' },
  { id: 'food-search', name: 'Food search', tier: 'free' },
  { id: 'calorie-target', name: 'Daily calorie target', tier: 'free' },
  { id: 'calorie-log', name: 'Daily calorie log', tier: 'free' },
  { id: 'meal-plans', name: 'Meal plans', tier: 'paid' },
];

export const pledge: Pledge = {
  title: 'Never removed from free',
  date: '2026-12-13',
  featureIds: ['barcode-scan', 'food-search', 'calorie-target', 'calorie-log'],
};

/** Public changelog of every change to the free tier. */
export const freeTierChangelog: FreeTierChange[] = [
  { date: '2026-12-13', featureId: 'barcode-scan', change: 'added', note: 'Barcode scanning is free and pledged.' },
  { date: '2026-12-13', featureId: 'food-search', change: 'added', note: 'Food search is free and pledged.' },
  { date: '2026-12-13', featureId: 'calorie-target', change: 'added', note: 'Daily calorie target is free and pledged.' },
  { date: '2026-12-13', featureId: 'calorie-log', change: 'added', note: 'Daily calorie log is free and pledged.' },
];

/** Settings navigation: each screen lists the screens one tap away. */
export const navigation: Record<string, string[]> = {
  settings: ['account', 'plan'],
  account: [],
  plan: ['free-pledge', 'upgrade'],
  'free-pledge': [],
  upgrade: [],
};

/** Fewest taps from `from` to `to`, or -1 if unreachable. */
export function tapsBetween(from: string, to: string, nav = navigation): number {
  const seen = new Set([from]);
  let frontier = [from];
  for (let taps = 0; frontier.length; taps++) {
    if (frontier.includes(to)) return taps;
    frontier = frontier.flatMap((s) => nav[s] ?? []).filter((s) => !seen.has(s) && seen.add(s));
  }
  return -1;
}

function pledgedFeatures(p: Pledge, catalog: Feature[]): Feature[] {
  return p.featureIds.map((id) => {
    const f = catalog.find((x) => x.id === id);
    if (!f) throw new Error(`pledged feature ${id} missing from catalog`);
    return f;
  });
}

function renderPledge(p: Pledge, catalog: Feature[]): string[] {
  return [`${p.title} (pledged ${p.date})`, ...pledgedFeatures(p, catalog).map((f) => `- ${f.name}`)];
}

export function renderPricingPage(catalog = features, p = pledge): string {
  const paid = catalog.filter((f) => f.tier === 'paid').map((f) => `- ${f.name}`);
  return ['Pricing', '', 'Free', ...renderPledge(p, catalog), '', 'Paid', ...paid].join('\n');
}

export function renderPledgeScreen(catalog = features, p = pledge): string {
  return ['Free features', ...renderPledge(p, catalog)].join('\n');
}

export function renderChangelog(log = freeTierChangelog, catalog = features): string {
  return [...log]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((c) => `${c.date} ${c.change} ${catalog.find((f) => f.id === c.featureId)?.name ?? c.featureId}: ${c.note}`)
    .join('\n');
}

/** Release gate: problems that must fail the release build. Empty means OK. */
export function releaseViolations(catalog = features, p = pledge, log = freeTierChangelog): string[] {
  const problems: string[] = [];
  for (const id of p.featureIds) {
    const f = catalog.find((x) => x.id === id);
    if (!f) problems.push(`pledged feature ${id} missing from catalog`);
    else if (f.tier !== 'free') problems.push(`pledged feature ${f.name} is gated behind payment`);
  }
  for (const c of log) {
    if (Number.isNaN(Date.parse(c.date))) problems.push(`changelog entry for ${c.featureId} has no valid date`);
  }
  for (const f of catalog.filter((x) => x.tier === 'free')) {
    if (!log.some((c) => c.featureId === f.id)) problems.push(`free feature ${f.name} missing from changelog`);
  }
  return problems;
}

/** In-app notice for a free user when a paid feature ships; null for paid users. */
export function newPaidFeatureNotice(plan: Plan, featureId: string, catalog = features, p = pledge): string | null {
  if (plan !== 'free') return null;
  const f = catalog.find((x) => x.id === featureId);
  if (!f || f.tier !== 'paid') throw new Error(`${featureId} is not a paid feature`);
  if (releaseViolations(catalog, p, []).some((v) => v.startsWith('pledged'))) {
    throw new Error('pledge broken; refusing to claim free features are unchanged');
  }
  return `New: ${f.name} is now available on the paid plan. No pledged free feature changed: ${pledgedFeatures(p, catalog).map((x) => x.name).join(', ')} remain free.`;
}

export function canUse(plan: Plan, featureId: string, catalog = features): boolean {
  const f = catalog.find((x) => x.id === featureId);
  return !!f && (f.tier === 'free' || plan === 'paid');
}

/** Post-release QA: pledged features a free account cannot use. Empty means pass. */
export function qaFreeAccount(catalog = features, p = pledge, use = canUse): string[] {
  return p.featureIds.filter((id) => !use('free', id, catalog));
}
