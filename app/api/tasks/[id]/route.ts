// one sticky note: GET its steps, POST what the founder decided about it
import { readSteps, sfBoard } from '@/lib/dashboard/board-read';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    return Response.json({ steps: await readSteps(id) });
  } catch (error) {
    return Response.json({ steps: [], error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}

type Action = 'retry' | 'approve' | 'reject' | 'unblock' | 'drop' | 'answer';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { action, note } = (await req.json().catch(() => ({}))) as { action?: Action; note?: string };
  const founder = sfBoard().as('founder');
  // only a task's owner (the login that posted it) may unblock, reopen or cancel it, and a profile is not the owner.
  // the site posts every idea's tasks, so it acts as itself for those
  const owner = sfBoard();
  const why = (note ?? '').trim().slice(0, 500);
  try {
    // the note goes on the thread first, so the agent reads it when it picks the task back up
    if (action === 'answer' && !why) return Response.json({ error: 'Type your answer first.' }, { status: 400 });
    if (why && action !== 'drop' && action !== 'answer') await founder.reply(id, `Founder: ${why}`);
    if (action === 'retry') await owner.tasks.reopen(id); // failed task goes back to Up next
    else if (action === 'unblock') await owner.tasks.unblock(id); // back to Up next, with the founder's note
    else if (action === 'drop') await owner.tasks.cancel(id, why || 'dropped by the founder');
    else if (action === 'answer') {
      // an agent asked the founder something: the answer becomes the task result, which every later agent reads
      const claim = await founder.tasks.claim(id, { lease: 60 });
      await claim.complete(`Founder answered: ${why}`.slice(0, 1000));
    } else if (action === 'approve' || action === 'reject') {
      // a decision is a task too: the founder claims it and completes it with the answer
      const claim = await founder.tasks.claim(id, { lease: 60 });
      await claim.complete(`${action === 'approve' ? 'Approved' : 'Rejected'} by the founder${why ? `: ${why}` : ''}`.slice(0, 1000));
    } else return Response.json({ error: 'unknown action' }, { status: 400 });
    return Response.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/only its owner/i.test(message))
      return Response.json({ error: 'An agent posted this note, so only that agent can move it. Your note is saved on it, and the agent reads it when it picks the note back up.' }, { status: 409 });
    return Response.json({ error: message }, { status: 502 });
  }
}
