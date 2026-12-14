// #77 the Build button and the founder's messages in the engineer chat
import { findBuildThread, openBuildThread, postTasks, sfBoard } from '@/lib/board/write';
import { onBuildMessage } from '@/lib/coordinator/ideas';
import { createLimiter, ideaChatEnabled } from '@/lib/idea-gate';

const limiter = createLimiter(60, 3_000); // a chat, so short gaps, but still capped per instance

export async function GET(req: Request) {
  const ref = new URL(req.url).searchParams.get('ref');
  if (!ref) return Response.json({ thread: null });
  try {
    const thread = await findBuildThread(ref);
    const messages = (thread?.replies ?? [])
      .filter((r) => /^(Founder|Engineer): /.test(r.text))
      .map((r) => ({ id: r.id, who: r.text.startsWith('Founder: ') ? 'founder' : 'engineer', text: r.text.replace(/^(Founder|Engineer): /, ''), at: r.createdAt }));
    return Response.json({ thread: thread?.id ?? null, messages });
  } catch (error) {
    return Response.json({ thread: null, messages: [], error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}

export async function POST(req: Request) {
  if (!ideaChatEnabled()) return Response.json({ error: 'Building is turned off for this demo.' }, { status: 403 });
  const { ref, idea, text } = (await req.json().catch(() => ({}))) as { ref?: string; idea?: string; text?: string };
  if (!ref || !/^[\w-]{3,80}$/.test(ref)) return Response.json({ error: 'Which idea?' }, { status: 400 });
  const message = (text ?? '').trim().slice(0, 2000);
  const busy = limiter.check();
  if (busy) return Response.json({ error: busy }, { status: 429 });
  limiter.take();
  try {
    const threadId = await openBuildThread(ref, (idea ?? '').slice(0, 1500));
    if (message) await sfBoard().as('founder').reply(threadId, `Founder: ${message}`);
    // the engineer owes a reply. n keeps task ids unique per message
    await postTasks([onBuildMessage({ ideaId: ref, idea: (idea ?? '').slice(0, 1500), threadId, revision: process.env.VERCEL_GIT_COMMIT_SHA || 'main', n: Date.now() })]);
    return Response.json({ thread: threadId });
  } catch (error) {
    limiter.undo();
    return Response.json({ error: `Could not reach the Board: ${error instanceof Error ? error.message : error}` }, { status: 502 });
  }
}
