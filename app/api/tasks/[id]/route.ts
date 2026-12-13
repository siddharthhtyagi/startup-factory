// steps a worker posted on one task, for the sticky note drawer
import { readSteps } from '@/lib/dashboard/board-read';

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  try {
    return Response.json({ steps: await readSteps(id) });
  } catch (error) {
    return Response.json({ steps: [], error: error instanceof Error ? error.message : String(error) }, { status: 502 });
  }
}
