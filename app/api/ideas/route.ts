// #35 the founder posts an idea; the orchestrator fans it out to both teams on the board
import { onIdea } from '@/lib/coordinator/ideas';
import { postTasks } from '@/lib/board/write';

import { cookies } from 'next/headers';
import { addProject, newVisitorId, parseProjects, PROJECTS_COOKIE, VISITOR_COOKIE } from '@/lib/visitor';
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
    // remember the idea in this browser, so the visitor finds their projects again
    const jar = await cookies();
    const year = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 365 };
    if (!jar.get(VISITOR_COOKIE)) jar.set(VISITOR_COOKIE, newVisitorId(), year);
    const projects = addProject(parseProjects(jar.get(PROJECTS_COOKIE)?.value), { ref: ideaId, title: text, at: new Date().toISOString() });
    jar.set(PROJECTS_COOKIE, JSON.stringify(projects), year);
    return Response.json({ ideaId, tasks: ids });
  } catch (error) {
    limiter.undo();
    return Response.json({ error: `Could not reach the Board: ${error instanceof Error ? error.message : error}` }, { status: 502 });
  }
}
