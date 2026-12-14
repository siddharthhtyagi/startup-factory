// server only: every evidence record in the knowledge repo, keyed by id
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseEvidence, type Evidence } from './evidence';

export async function readEvidence(): Promise<Record<string, Evidence>> {
  const dir = path.join(process.cwd(), 'workspace/customer-development/evidence');
  const files = await readdir(dir).catch(() => [] as string[]);
  const all = await Promise.all(
    files.filter((f) => /^E-[\w-]+\.md$/.test(f)).map(async (f) => parseEvidence(f.slice(0, -3), await readFile(path.join(dir, f), 'utf8'))),
  );
  return Object.fromEntries(all.map((e) => [e.id, e]));
}
