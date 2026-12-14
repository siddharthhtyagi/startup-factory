// #76 a build's page with its own css and js inlined, so it runs sandboxed: in /try or in a frame's srcdoc
import { allowed, type Build } from './build-files';
import { getTarget } from '../target';

export const raw = (branch: string, path: string) =>
  fetch(`https://raw.githubusercontent.com/${getTarget().repo}/${branch}/${path}`, { next: { revalidate: 300 } });

export async function inline(html: string, branch: string, dir: string) {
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


/** the build's index.html, ready to run, or null when GitHub has not got it */
export async function buildPage(b: Build): Promise<string | null> {
  const path = `${b.dir}index.html`;
  if (!allowed(b.branch, path)) return null;
  const res = await raw(b.branch, path).catch(() => null);
  return res?.ok ? inline(await res.text(), b.branch, b.dir) : null;
}
