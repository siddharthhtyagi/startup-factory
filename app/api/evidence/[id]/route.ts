// #54 one evidence record, so the dashboard can show who said what instead of a bare E-id
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { parseEvidence } from '@/lib/dashboard/evidence';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^E-[\w-]+$/.test(id)) return NextResponse.json({ error: 'bad id' }, { status: 400 });
  const file = path.join(process.cwd(), 'workspace/customer-development/evidence', `${id}.md`);
  const text = await readFile(file, 'utf8').catch(() => null);
  if (!text) return NextResponse.json({ error: `${id} is not in the knowledge repo yet` }, { status: 404 });
  return NextResponse.json(parseEvidence(id, text));
}
