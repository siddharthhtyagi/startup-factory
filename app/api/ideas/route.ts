// #35 the founder posts an idea; the orchestrator fans it out to both teams on the board
import { onIdea } from '@/lib/coordinator/ideas';
import { postTasks } from '@/lib/board/write';

import { createLimiter, ideaChatEnabled, passcodeOk } from '@/lib/idea-gate';

const MAX_CHARS = 1500;
const limiter = createLimiter();

export async function POST(req: Request) {
  if (!ideaChatEnabled()) return Response.json({ error: 'The idea chat is turned off for this demo.' }, { status: 403 });
  const { text, passcode } = (await req.json().catch(() => ({}))) as { text?: unknown; passcode?: unknown };
  if (!passcodeOk(passcode)) return Response.json({ error: 'Wrong demo passcode. Anyone can watch the board, posting needs the passcode.' }, { status: 401 });
  if (typeof text !== 'string' || text.trim().length < 10) return Response.json({ error: 'Describe the idea in a sentence or two.' }, { status: 400 });
  if (text.length > MAX_CHARS) return Response.json({ error: `Keep it under ${MAX_CHARS} characters.` }, { status: 400 });
  const busy = limiter.check();
  if (busy) return Response.json({ error: busy }, { status: 429 });
  limiter.take();

  const ideaId = `idea-${Date.now().toString(36)}`;
  const revision = process.env.VERCEL_GIT_COMMIT_SHA || 'main';
  try {
    const ids = await postTasks(onIdea({ ideaId, text, revision }));
    return Response.json({ ideaId, tasks: ids });
  } catch (error) {
    limiter.undo();
    return Response.json({ error: `Could not reach the Board: ${error instanceof Error ? error.message : error}` }, { status: 502 });
  }
}
