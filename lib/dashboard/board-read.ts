// reads the four startup-factory channels from the board. server only
import { board } from '@vercel/board';
import { boardName } from '../board-name';
import type { BoardTask } from './notes';

export const CHANNELS = ['customer-development', 'product-development', 'verification', 'decisions'] as const;

const profileOf = (actor?: string | null) => (actor?.includes('+') ? actor.split('+').at(-1)! : null);

export const sfBoard = () => board({ name: boardName() });

export async function readBoard(): Promise<BoardTask[]> {
  const b = sfBoard();
  const pages = await Promise.all(
    CHANNELS.map((channel) =>
      b.threads({ channel, limit: 100 }).catch((e: unknown) => {
        throw new Error(`#${channel}: ${e instanceof Error ? e.message : String(e)}`);
      }),
    ),
  );
  return pages.flatMap((page, i) =>
    page.threads
      .map(({ message: m }) => m)
      .filter((m) => m.task)
      .map((m) => {
        const t = m.task as unknown as { state: string; result?: string | null; reason?: string | null; blocked?: unknown; claim?: { actor: string } | null };
        const blocked = t.blocked && typeof t.blocked === 'object' ? ((t.blocked as { reason?: string }).reason ?? 'blocked') : ((t.blocked as string | null) ?? null);
        return {
          id: m.id,
          channel: CHANNELS[i],
          text: m.text,
          labels: (m.labels ?? {}) as Record<string, string>,
          state: t.state,
          result: t.result ?? null,
          reason: t.reason ?? null,
          blocked,
          claimedBy: t.state === 'claimed' ? profileOf(t.claim?.actor) : null,
          createdBy: (m.by as { profile?: string | null } | undefined)?.profile ?? null,
          createdAt: m.createdAt,
        };
      }),
  );
}

/** one task's thread: the progress notes a worker posted while it worked */
export async function readSteps(id: string) {
  const { replies } = await sfBoard().thread(id);
  return replies.map((m) => ({ id: m.id, text: m.text, at: m.createdAt, by: (m as { author?: { name?: string } }).author?.name ?? null }));
}
