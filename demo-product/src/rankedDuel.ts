/**
 * Level-capped ranked duel mode.
 *
 * In ranked matches every card is played at RANKED_CARD_LEVEL, so stats depend
 * only on the card, never on how much the owner has spent or upgraded. The
 * store only sells cosmetics (including a cosmetic battle pass), and an
 * experiment tracker measures whether target-segment players choose the mode
 * and start a purchase.
 */

export const RANKED_CARD_LEVEL = 10;

export interface CardStats {
  attack: number;
  health: number;
  speed: number;
}

export interface CardDefinition {
  id: string;
  name: string;
  baseStats: CardStats; // stats at level 1
  growthPerLevel: CardStats;
}

export interface OwnedCard {
  cardId: string;
  level: number; // the player's own upgrade level, ignored in ranked
}

export interface PlayerAccount {
  id: string;
  totalSpendCents: number;
  deck: OwnedCard[];
}

export const sampleCards: CardDefinition[] = [
  { id: 'knight', name: 'Knight', baseStats: { attack: 4, health: 10, speed: 2 }, growthPerLevel: { attack: 1, health: 3, speed: 0 } },
  { id: 'archer', name: 'Archer', baseStats: { attack: 5, health: 6, speed: 3 }, growthPerLevel: { attack: 2, health: 1, speed: 0 } },
  { id: 'golem', name: 'Golem', baseStats: { attack: 3, health: 16, speed: 1 }, growthPerLevel: { attack: 1, health: 4, speed: 0 } },
];

export function statsAtLevel(card: CardDefinition, level: number): CardStats {
  if (!Number.isInteger(level) || level < 1) throw new Error(`invalid level ${level}`);
  const n = level - 1;
  return {
    attack: card.baseStats.attack + card.growthPerLevel.attack * n,
    health: card.baseStats.health + card.growthPerLevel.health * n,
    speed: card.baseStats.speed + card.growthPerLevel.speed * n,
  };
}

export interface MatchLogEntry {
  matchId: string;
  playerId: string;
  paying: boolean;
  cardId: string;
  level: number;
  stats: CardStats;
}

export interface RankedMatch {
  id: string;
  players: [string, string];
  log: MatchLogEntry[];
}

function findCard(cards: CardDefinition[], id: string): CardDefinition {
  const card = cards.find((c) => c.id === id);
  if (!card) throw new Error(`unknown card ${id}`);
  return card;
}

/** Build a ranked match. Every card is set to RANKED_CARD_LEVEL regardless of the owner's level or spend. */
export function startRankedMatch(
  matchId: string,
  a: PlayerAccount,
  b: PlayerAccount,
  cards: CardDefinition[] = sampleCards,
): RankedMatch {
  if (a.id === b.id) throw new Error('a player cannot duel themselves');
  const log: MatchLogEntry[] = [];
  for (const player of [a, b]) {
    for (const owned of player.deck) {
      const card = findCard(cards, owned.cardId);
      log.push({
        matchId,
        playerId: player.id,
        paying: player.totalSpendCents > 0,
        cardId: card.id,
        level: RANKED_CARD_LEVEL,
        stats: statsAtLevel(card, RANKED_CARD_LEVEL),
      });
    }
  }
  return { id: matchId, players: [a.id, b.id], log };
}

export interface ParityMismatch {
  cardId: string;
  matchId: string;
  playerId: string;
  expected: { level: number; stats: CardStats };
  actual: { level: number; stats: CardStats };
}

export interface ParityReport {
  ok: boolean;
  payingEntries: number;
  nonPayingEntries: number;
  mismatches: ParityMismatch[];
}

function sameStats(x: CardStats, y: CardStats): boolean {
  return x.attack === y.attack && x.health === y.health && x.speed === y.speed;
}

/**
 * Compare the logged level and stats of each card across paying and non-paying
 * accounts. Every entry for a card must match the first non-paying entry seen
 * for that card (or the first entry, if no non-paying account played it), and
 * every level must equal RANKED_CARD_LEVEL.
 */
export function checkStatParity(logs: MatchLogEntry[]): ParityReport {
  const reference = new Map<string, MatchLogEntry>();
  for (const e of logs) if (!e.paying && !reference.has(e.cardId)) reference.set(e.cardId, e);
  for (const e of logs) if (!reference.has(e.cardId)) reference.set(e.cardId, e);

  const mismatches: ParityMismatch[] = [];
  for (const e of logs) {
    const ref = reference.get(e.cardId)!;
    if (e.level !== RANKED_CARD_LEVEL || e.level !== ref.level || !sameStats(e.stats, ref.stats)) {
      mismatches.push({
        cardId: e.cardId,
        matchId: e.matchId,
        playerId: e.playerId,
        expected: { level: RANKED_CARD_LEVEL, stats: ref.stats },
        actual: { level: e.level, stats: e.stats },
      });
    }
  }
  return {
    ok: mismatches.length === 0,
    payingEntries: logs.filter((e) => e.paying).length,
    nonPayingEntries: logs.filter((e) => !e.paying).length,
    mismatches,
  };
}

// ---------- Store ----------

export type ItemEffect =
  | { type: 'cosmetic'; slot: 'card_skin' | 'card_back' | 'board' | 'emote' | 'avatar' }
  | { type: 'stat_boost'; stat: keyof CardStats; amount: number }
  | { type: 'level_up'; levels: number }
  | { type: 'upgrade_speed'; multiplier: number };

export interface StoreItem {
  id: string;
  name: string;
  priceCents: number;
  kind: 'cosmetic' | 'battle_pass';
  effects: ItemEffect[]; // for a battle pass: the effects of all its rewards
}

export const sampleCatalog: StoreItem[] = [
  { id: 'skin-knight-frost', name: 'Frost Knight skin', priceCents: 499, kind: 'cosmetic', effects: [{ type: 'cosmetic', slot: 'card_skin' }] },
  { id: 'back-aurora', name: 'Aurora card back', priceCents: 299, kind: 'cosmetic', effects: [{ type: 'cosmetic', slot: 'card_back' }] },
  { id: 'emote-gg', name: 'GG emote', priceCents: 199, kind: 'cosmetic', effects: [{ type: 'cosmetic', slot: 'emote' }] },
  {
    id: 'pass-season-1',
    name: 'Season 1 Battle Pass',
    priceCents: 999,
    kind: 'battle_pass',
    effects: [
      { type: 'cosmetic', slot: 'board' },
      { type: 'cosmetic', slot: 'avatar' },
      { type: 'cosmetic', slot: 'card_skin' },
    ],
  },
];

export interface CatalogViolation {
  itemId: string;
  reason: string;
}

export interface CatalogReview {
  ok: boolean;
  violations: CatalogViolation[];
}

/** Review a store catalog: every purchasable item must be cosmetic only. */
export function reviewCatalog(catalog: StoreItem[]): CatalogReview {
  const violations: CatalogViolation[] = [];
  for (const item of catalog) {
    if (item.effects.length === 0) violations.push({ itemId: item.id, reason: 'item has no declared effects' });
    for (const effect of item.effects) {
      if (effect.type !== 'cosmetic') violations.push({ itemId: item.id, reason: `non-cosmetic effect: ${effect.type}` });
    }
  }
  return { ok: violations.length === 0, violations };
}

export interface Store {
  items: readonly StoreItem[];
  find(itemId: string): StoreItem;
}

/** Create a store. Refuses any catalog that fails review, so a non-cosmetic item can never be listed. */
export function createStore(catalog: StoreItem[] = sampleCatalog): Store {
  const review = reviewCatalog(catalog);
  if (!review.ok) {
    throw new Error(`catalog rejected: ${review.violations.map((v) => `${v.itemId} (${v.reason})`).join(', ')}`);
  }
  const items = Object.freeze(catalog.map((i) => ({ ...i, effects: [...i.effects] })));
  return {
    items,
    find(itemId) {
      const item = items.find((i) => i.id === itemId);
      if (!item) throw new Error(`unknown store item ${itemId}`);
      return item;
    },
  };
}

// ---------- Willingness-to-choose-and-pay experiment ----------

export type DuelMode = 'level_capped_ranked' | 'pay_to_upgrade';

export interface ModeOffer {
  mode: 'level_capped_ranked';
  cardLevel: number;
  pricing: { itemId: string; name: string; priceCents: number; kind: StoreItem['kind'] }[];
}

export interface ExperimentResults {
  exposed: number;
  choseLevelCapped: number;
  chosePayToUpgrade: number;
  startedPurchase: number;
  choiceShare: number; // share of exposed players who chose the level-capped mode
  purchaseStartShare: number; // share of exposed players who started a cosmetic or battle-pass purchase
}

interface Participant {
  choice?: DuelMode;
  purchaseStarts: string[];
}

export class ModeExperiment {
  private participants = new Map<string, Participant>();
  private readonly store: Store;
  private readonly targetSegment: string;

  constructor(targetSegment: string, store: Store = createStore()) {
    this.targetSegment = targetSegment;
    this.store = store;
  }

  /** Show the mode and its cosmetic-only pricing to a recruited player. Only target-segment players are enrolled. */
  showOffer(playerId: string, segment: string): ModeOffer {
    if (segment !== this.targetSegment) {
      throw new Error(`player ${playerId} is not in target segment ${this.targetSegment}`);
    }
    if (!this.participants.has(playerId)) this.participants.set(playerId, { purchaseStarts: [] });
    return {
      mode: 'level_capped_ranked',
      cardLevel: RANKED_CARD_LEVEL,
      pricing: this.store.items.map((i) => ({ itemId: i.id, name: i.name, priceCents: i.priceCents, kind: i.kind })),
    };
  }

  /** Record which mode an exposed player chose. A later choice replaces an earlier one. */
  recordChoice(playerId: string, mode: DuelMode): void {
    this.participant(playerId).choice = mode;
  }

  /** Record that an exposed player started buying a store item. */
  recordPurchaseStart(playerId: string, itemId: string): void {
    const item = this.store.find(itemId);
    this.participant(playerId).purchaseStarts.push(item.id);
  }

  results(): ExperimentResults {
    const all = [...this.participants.values()];
    const exposed = all.length;
    const choseLevelCapped = all.filter((p) => p.choice === 'level_capped_ranked').length;
    const chosePayToUpgrade = all.filter((p) => p.choice === 'pay_to_upgrade').length;
    const startedPurchase = all.filter((p) => p.purchaseStarts.length > 0).length;
    const share = (n: number) => (exposed === 0 ? 0 : n / exposed);
    return {
      exposed,
      choseLevelCapped,
      chosePayToUpgrade,
      startedPurchase,
      choiceShare: share(choseLevelCapped),
      purchaseStartShare: share(startedPurchase),
    };
  }

  private participant(playerId: string): Participant {
    const p = this.participants.get(playerId);
    if (!p) throw new Error(`player ${playerId} was not shown the offer`);
    return p;
  }
}
