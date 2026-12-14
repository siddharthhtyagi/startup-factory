// #76 try a build: serve its page from its own branch, so a judge can use the app the agents built.
// the page runs sandboxed (its own opaque origin), so its scripts can never touch this site.
// a sandboxed page may not load its own css and js, so the page comes with them inlined
import { allowed, segBranch, typeOf } from '@/lib/dashboard/build-files';
import { getTarget } from '@/lib/target';

const raw = (branch: string, path: string) =>
  fetch(`https://raw.githubusercontent.com/${getTarget().repo}/${branch}/${path}`, { next: { revalidate: 300 } });

async function inline(html: string, branch: string, dir: string) {
  const local = (href: string) => !/^(https?:)?\/\//.test(href) && !href.startsWith('data:') && allowed(branch, dir + href);
  const text = async (href: string) => {
    const r = await raw(branch, dir + href);
    return r.ok ? (await r.text()).replace(/<\/(script|style)/gi, '<\\/$1') : null;
  };
  const jobs: Promise<[string, string]>[] = [];
  for (const m of html.matchAll(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*href=["']([^"']+)["'][^>]*>/gi))
    if (local(m[1])) jobs.push(text(m[1]).then((css) => [m[0], css === null ? m[0] : `<style>\n${css}\n</style>`]));
  for (const m of html.matchAll(/<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)><\/script>/gi))
    if (local(m[2])) jobs.push(text(m[2]).then((js) => [m[0], js === null ? m[0] : `<script${m[1]}${m[3]}>\n${js}\n</script>`]));
  let out = html;
  for (const [tag, rep] of await Promise.all(jobs)) out = out.replace(tag, () => rep);
  return out;
}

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
