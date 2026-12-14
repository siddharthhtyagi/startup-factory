export type OrderMode = 'dine-in' | 'takeout' | 'delivery';
export type FryPacking = 'separate' | 'on-top';

export interface OrderItem {
  name: string;
  isFrySalad: boolean;
  /** Customer's choice for fry salads; defaults to 'separate' for takeout and delivery. */
  fryPacking?: FryPacking;
}

export interface Order {
  id: string;
  mode: OrderMode;
  items: OrderItem[];
}

export const VENTED_FRIES_LINE = 'Fries - pack in separate vented container, away from greens and dressing';

const isToGo = (order: Order) => order.mode === 'takeout' || order.mode === 'delivery';

/** How the fries of an item will be packed, or undefined when the item has no packing choice. */
export function fryPackingFor(order: Order, item: OrderItem): FryPacking | undefined {
  if (!item.isFrySalad || !isToGo(order)) return undefined;
  return item.fryPacking ?? 'separate';
}

/** Kitchen ticket: one line per item, plus a separate line for each vented fries container. */
export function ticketLines(order: Order): string[] {
  const lines = [`${order.id} ${order.mode.toUpperCase()}`];
  for (const item of order.items) {
    const packing = fryPackingFor(order, item);
    lines.push(packing === 'on-top' ? `${item.name} (fries on top)` : item.name);
    if (packing === 'separate') lines.push(`${VENTED_FRIES_LINE} (${item.name})`);
  }
  return lines;
}

/** Customer-facing order page text, including the fries packing note and choice. */
export function renderOrderPage(order: Order): string {
  const lines: string[] = [];
  order.items.forEach((item, index) => {
    lines.push(item.name);
    const packing = fryPackingFor(order, item);
    if (packing === undefined) return;
    lines.push(
      packing === 'separate'
        ? '  Your fries come packed separately in a vented container so they stay crisp.'
        : '  Your fries will be placed on top of the salad.',
    );
    lines.push(`  ${packing === 'on-top' ? '[x]' : '[ ]'} Place fries on top of the salad instead (item ${index})`);
  });
  return lines.join('\n');
}

/** Customer toggles fries on top for one item. Returns a new order; input is not mutated. */
export function setFriesOnTop(order: Order, itemIndex: number, onTop: boolean): Order {
  const item = order.items[itemIndex];
  if (!item || fryPackingFor(order, item) === undefined) {
    throw new Error(`item ${itemIndex} has no fries packing choice`);
  }
  return {
    ...order,
    items: order.items.map((it, i) => (i === itemIndex ? { ...it, fryPacking: onTop ? 'on-top' : 'separate' } : it)),
  };
}

export interface CrispnessRating {
  packing: FryPacking;
  score: number; // 1 to 5, after a 20-minute hold, taster blind to packing
}

/** Summarize a blind crispness test. */
export function summarizeCrispnessTest(ratings: CrispnessRating[]) {
  for (const r of ratings) {
    if (!Number.isInteger(r.score) || r.score < 1 || r.score > 5) throw new Error(`score out of range: ${r.score}`);
  }
  const mean = (p: FryPacking) => {
    const scores = ratings.filter((r) => r.packing === p).map((r) => r.score);
    if (scores.length === 0) throw new Error(`no ratings for ${p}`);
    return scores.reduce((a, b) => a + b, 0) / scores.length;
  };
  const separate = mean('separate');
  const onTop = mean('on-top');
  return { separate, onTop, separateIsCrisper: separate > onTop };
}
