export type Category = 'meat' | 'fish' | 'dairy' | 'egg' | 'gluten' | 'nuts' | 'produce' | 'pantry';

export interface Ingredient {
  name: string;
  unit: string;
  category: Category;
  centsPerUnit: number;
}

export interface Recipe {
  id: string;
  name: string;
  /** Quantity of each ingredient for one serving. */
  perServing: Record<string, number>;
}

export interface GroceryLine {
  name: string;
  quantity: number;
  unit: string;
  estimatedCost: number; // dollars
}

export interface WeekPlan {
  cap: number;
  householdSize: number;
  dinners: Recipe[];
  groceryList: GroceryLine[];
  estimatedTotal: number; // dollars
}

export const ingredients: Record<string, Ingredient> = {
  chicken: { name: 'chicken', unit: 'lb', category: 'meat', centsPerUnit: 399 },
  'ground beef': { name: 'ground beef', unit: 'lb', category: 'meat', centsPerUnit: 549 },
  salmon: { name: 'salmon', unit: 'lb', category: 'fish', centsPerUnit: 999 },
  eggs: { name: 'eggs', unit: 'each', category: 'egg', centsPerUnit: 35 },
  cheese: { name: 'cheese', unit: 'oz', category: 'dairy', centsPerUnit: 40 },
  pasta: { name: 'pasta', unit: 'oz', category: 'gluten', centsPerUnit: 12 },
  tortillas: { name: 'tortillas', unit: 'each', category: 'gluten', centsPerUnit: 25 },
  peanuts: { name: 'peanuts', unit: 'oz', category: 'nuts', centsPerUnit: 30 },
  rice: { name: 'rice', unit: 'cup', category: 'pantry', centsPerUnit: 30 },
  'black beans': { name: 'black beans', unit: 'cup', category: 'pantry', centsPerUnit: 60 },
  lentils: { name: 'lentils', unit: 'cup', category: 'pantry', centsPerUnit: 45 },
  'canned tomatoes': { name: 'canned tomatoes', unit: 'cup', category: 'pantry', centsPerUnit: 70 },
  onion: { name: 'onion', unit: 'each', category: 'produce', centsPerUnit: 80 },
  potatoes: { name: 'potatoes', unit: 'lb', category: 'produce', centsPerUnit: 99 },
  broccoli: { name: 'broccoli', unit: 'lb', category: 'produce', centsPerUnit: 199 },
  spinach: { name: 'spinach', unit: 'oz', category: 'produce', centsPerUnit: 50 },
  'bell pepper': { name: 'bell pepper', unit: 'each', category: 'produce', centsPerUnit: 120 },
  tofu: { name: 'tofu', unit: 'oz', category: 'pantry', centsPerUnit: 18 },
};

export const recipes: Recipe[] = [
  { id: 'R1', name: 'Chicken and rice', perServing: { chicken: 0.4, rice: 0.5, broccoli: 0.25 } },
  { id: 'R2', name: 'Beef tacos', perServing: { 'ground beef': 0.3, tortillas: 2, cheese: 1, onion: 0.25 } },
  { id: 'R3', name: 'Baked salmon and potatoes', perServing: { salmon: 0.4, potatoes: 0.5 } },
  { id: 'R4', name: 'Chicken fajitas', perServing: { chicken: 0.3, tortillas: 2, 'bell pepper': 0.5, onion: 0.25 } },
  { id: 'R5', name: 'Bean and rice bowl', perServing: { 'black beans': 0.5, rice: 0.5, onion: 0.25 } },
  { id: 'R6', name: 'Lentil soup', perServing: { lentils: 0.5, 'canned tomatoes': 0.5, onion: 0.25 } },
  { id: 'R7', name: 'Pasta marinara', perServing: { pasta: 4, 'canned tomatoes': 0.5 } },
  { id: 'R8', name: 'Spinach omelette', perServing: { eggs: 2, spinach: 1, cheese: 1 } },
  { id: 'R9', name: 'Tofu stir-fry', perServing: { tofu: 5, broccoli: 0.25, rice: 0.5 } },
  { id: 'R10', name: 'Peanut noodles', perServing: { pasta: 3, peanuts: 1, 'bell pepper': 0.25 } },
  { id: 'R11', name: 'Loaded baked potatoes', perServing: { potatoes: 0.75, cheese: 1, broccoli: 0.2 } },
  { id: 'R12', name: 'Veggie fried rice', perServing: { rice: 0.75, eggs: 1, 'bell pepper': 0.25, onion: 0.25 } },
];

const toCents = (dollars: number) => Math.round(dollars * 100);
const toDollars = (cents: number) => cents / 100;

/** True when a recipe uses an ingredient whose name or category is excluded. */
function isExcluded(recipe: Recipe, exclusions: string[]): boolean {
  const ex = new Set(exclusions.map((e) => e.toLowerCase()));
  return Object.keys(recipe.perServing).some((n) => ex.has(n) || ex.has(ingredients[n].category));
}

function recipeCents(recipe: Recipe, householdSize: number): number {
  return Object.entries(recipe.perServing).reduce(
    (sum, [n, q]) => sum + q * householdSize * ingredients[n].centsPerUnit,
    0,
  );
}

/** Merge the ingredients of several dinners into one line per ingredient. */
export function buildGroceryList(dinners: Recipe[], householdSize: number): GroceryLine[] {
  const qty = new Map<string, number>();
  for (const r of dinners) {
    for (const [n, q] of Object.entries(r.perServing)) qty.set(n, (qty.get(n) ?? 0) + q * householdSize);
  }
  return [...qty.entries()]
    .map(([name, quantity]) => ({
      name,
      quantity: Math.round(quantity * 100) / 100,
      unit: ingredients[name].unit,
      estimatedCost: toDollars(Math.round(quantity * ingredients[name].centsPerUnit)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Pick 7 distinct dinners from the fixed recipe set, cheapest first, that respect
 * the exclusions and keep the merged grocery estimate within the weekly cap.
 */
export function planWeek(cap: number, householdSize: number, exclusions: string[] = []): WeekPlan {
  if (!(cap > 0)) throw new Error('cap must be positive');
  if (!Number.isInteger(householdSize) || householdSize < 1) throw new Error('household size must be a positive integer');
  const eligible = recipes
    .filter((r) => !isExcluded(r, exclusions))
    .sort((a, b) => recipeCents(a, householdSize) - recipeCents(b, householdSize));
  if (eligible.length < 7) throw new Error(`only ${eligible.length} recipes fit those exclusions; need 7`);
  const dinners = eligible.slice(0, 7);
  const groceryList = buildGroceryList(dinners, householdSize);
  const totalCents = groceryList.reduce((s, l) => s + toCents(l.estimatedCost), 0);
  if (totalCents > toCents(cap)) {
    throw new Error(`cheapest 7 dinners cost $${toDollars(totalCents).toFixed(2)}, over the $${cap.toFixed(2)} cap`);
  }
  return { cap, householdSize, dinners, groceryList, estimatedTotal: toDollars(totalCents) };
}

export interface ReceiptResult {
  cap: number;
  receiptTotal: number;
  /** receiptTotal minus cap: positive means over the cap, negative means under. */
  difference: number;
  message: string;
}

/** Compare the real receipt total for a week against that week's cap. */
export function compareReceipt(plan: Pick<WeekPlan, 'cap'>, receiptTotal: number): ReceiptResult {
  if (!(receiptTotal >= 0)) throw new Error('receipt total must be zero or more');
  const diffCents = toCents(receiptTotal) - toCents(plan.cap);
  const amount = `$${toDollars(Math.abs(diffCents)).toFixed(2)}`;
  const message = diffCents > 0 ? `${amount} over cap` : diffCents < 0 ? `${amount} under cap` : 'exactly at cap';
  return { cap: plan.cap, receiptTotal, difference: toDollars(diffCents), message };
}
