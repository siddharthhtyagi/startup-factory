// reads the four startup-factory channels from the board. server only
import { board } from '@vercel/board';
import type { BoardTask } from './trace';

export const CHANNELS = ['customer-development', 'product-development', 'verification', 'decisions'] as const;

// the board records who created a task, not who did it, so name the worker by capability
const WORKER: Record<string, string> = {
  'market-research': 'researcher-1',
  'customer-question': 'researcher-1',
  'customer-research': 'researcher-1',
  'product-scan': 'engineer-1',
  'customer-critique': 'customer-critic-1',
  engineering: 'engineer-1',
  verification: 'verifier-1',
};

export async function readBoard(): Promise<BoardTask[]> {
  const b = board({ name: process.env.BOARD_NAME || 'startup-factory' });
  const pages = await Promise.all(CHANNELS.map((channel) => b.threads({ channel, limit: 50 }).catch((e: unknown) => {
        throw new Error(`#${channel}: ${e instanceof Error ? e.message : String(e)}`);
      })));
  return pages.flatMap((page, i) =>
    page.threads
      .map(({ message: m }) => m)
      .filter((m) => m.task)
      .map((m) => {
        const t = m.task as unknown as { state: string; result?: string | null; reason?: string | null; blocked?: unknown; };
        const blocked = t.blocked && typeof t.blocked === 'object' ? (t.blocked as { reason?: string }).reason ?? 'blocked' : (t.blocked as string | null) ?? null;
        return {
          id: m.id,
          channel: CHANNELS[i],
          text: m.text,
          labels: (m.labels ?? {}) as Record<string, string>,
          state: t.state,
          result: t.result ?? null,
          reason: t.reason ?? null,
          blocked,
          by: WORKER[(m.labels as Record<string, string> | undefined)?.capability ?? ''] ?? null,
          createdAt: m.createdAt,
        };
      }),
  );
}
