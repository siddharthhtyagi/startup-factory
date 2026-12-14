// #76 try a build: serve its page from its own branch, so a judge can use the app the agents built.
// the page runs sandboxed (its own opaque origin), so its scripts can never touch this site.
// a sandboxed page may not load its own css and js, so the page comes with them inlined
import { allowed, segBranch, typeOf } from '@/lib/dashboard/build-files';
import { inline, raw } from '@/lib/dashboard/build-page';

export async function GET(_req: Request, { params }: { params: Promise<{ branch: string; path: string[] }> }) {
  const { branch: seg, path: parts } = await params;
  const branch = segBranch(seg);
  const path = parts.join('/');
  if (!allowed(branch, path)) return new Response('Not a build file', { status: 404 });
  const res = await raw(branch, path);
  if (!res.ok) return new Response(`Could not load ${path} from ${branch}`, { status: res.status === 404 ? 404 : 502 });
  const headers = { 'content-type': typeOf(path), 'content-security-policy': 'sandbox allow-scripts allow-forms allow-modals', 'cache-control': 'public, max-age=60' };
  if (path.endsWith('.html')) return new Response(await inline(await res.text(), branch, path.slice(0, path.lastIndexOf('/') + 1)), { headers });
  return new Response(await res.arrayBuffer(), { headers });
}
