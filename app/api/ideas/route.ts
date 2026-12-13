// #35 the founder posts an idea; the orchestrator fans it out to both teams on the board
import { onIdea } from '@/lib/coordinator/ideas';
import { postTasks } from '@/lib/board/write';

const MAX_CHARS = 1500;
let lastPost = 0; // cheap guard so a public demo cannot flood the agents

export async function POST(req: Request) {
  const { text } = (await req.json().catch(() => ({}))) as { text?: unknown };
  if (typeof text !== 'string' || text.trim().length < 10) return Response.json({ error: 'Describe the idea in a sentence or two.' }, { status: 400 });
  if (text.length > MAX_CHARS) return Response.json({ error: `Keep it under ${MAX_CHARS} characters.` }, { status: 400 });
  if (Date.now() - lastPost < 30_000) return Response.json({ error: 'The agents just got an idea. Try again in 30 seconds.' }, { status: 429 });
  lastPost = Date.now();

  const ideaId = `idea-${Date.now().toString(36)}`;
  const revision = process.env.VERCEL_GIT_COMMIT_SHA || 'main';
  try {
    const ids = await postTasks(onIdea({ ideaId, text, revision }));
    return Response.json({ ideaId, tasks: ids });
  } catch (error) {
    lastPost = 0;
    return Response.json({ error: `Could not reach the Board: ${error instanceof Error ? error.message : error}` }, { status: 502 });
  }
}
