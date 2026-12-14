// #76 the files one build wrote, listed from its own branch on GitHub
import { allowed } from '@/lib/dashboard/build-files';
import { getTarget } from '@/lib/target';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const branch = url.searchParams.get('branch') ?? '';
  const dir = url.searchParams.get('dir') ?? '';
  if (!allowed(branch, dir)) return Response.json({ error: 'Not a build' }, { status: 400 });
  const headers: Record<string, string> = { accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com/repos/${getTarget().repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, { headers, next: { revalidate: 300 } });
  if (!res.ok) return Response.json({ error: `GitHub said ${res.status}` }, { status: 502 });
  const { tree } = (await res.json()) as { tree: { path: string; type: string }[] };
  const files = tree.filter((t) => t.type === 'blob' && t.path.startsWith(dir)).map((t) => t.path.slice(dir.length));
  return Response.json({ files, repo: getTarget().repo });
}
