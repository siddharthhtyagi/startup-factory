// the chat view of one idea: what the founder asked and what each team said back, in order
import type { BoardTask } from './trace';
import { title } from './trace';

export type FeedItem = { id: string; team: 'customer' | 'product' | 'founder'; who: string; headline: string; text: string; state: string; at: string };
export type IdeaFeed = { ref: string; idea: string; items: FeedItem[] };

const ref = (text: string) => text.match(/^REF: (\S+)/m)?.[1];
const idea = (text: string) => text.match(/\nIDEA: ([\s\S]*?)(?=\nRE: |\n\n```|$)/)?.[1]?.trim() ?? '';

export function latestIdea(tasks: BoardTask[]): IdeaFeed | null {
  const withRef = tasks.filter((t) => ref(t.text));
  if (!withRef.length) return null;
  const newest = withRef.reduce((a, b) => (a.createdAt > b.createdAt ? a : b));
  const r = ref(newest.text)!;
  const mine = withRef.filter((t) => ref(t.text) === r).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const first = mine[0];

  const items: FeedItem[] = mine.map((t) => ({
    id: t.id,
    team: t.channel === 'product-development' ? 'product' : t.channel === 'decisions' ? 'founder' : 'customer',
    who: t.by ?? 'orchestrator',
    headline: title(t.text),
    text:
      t.state === 'completed'
        ? (t.result ?? 'done')
        : t.state === 'failed'
          ? `Failed: ${t.reason ?? 'unknown'}`
          : t.state === 'blocked'
            ? `Blocked: ${t.blocked ?? ''}`
            : t.state === 'claimed'
              ? 'Working on it…'
              : 'Waiting for a free agent…',
    state: t.state,
    at: t.createdAt,
  }));
  return { ref: r, idea: idea(first.text), items };
}
