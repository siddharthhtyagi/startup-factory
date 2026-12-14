// each browser gets an anonymous visitor id and remembers the ideas it pitched, so a visitor
// sees their own projects without an account. both live in cookies on that browser only.
export const VISITOR_COOKIE = 'sf_visitor';
export const PROJECTS_COOKIE = 'sf_projects';
const MAX = 12;

export type Project = { ref: string; title: string; at: string };

export function parseProjects(raw: string | undefined): Project[] {
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list.filter((p): p is Project => !!p && typeof p.ref === 'string' && typeof p.title === 'string' && typeof p.at === 'string');
  } catch {
    return [];
  }
}

/** newest first, one entry per idea, capped so the cookie stays small */
export function addProject(list: Project[], p: Project): Project[] {
  const title = p.title.replace(/\s+/g, ' ').trim();
  const short = title.length > 90 ? `${title.slice(0, 89)}…` : title;
  return [{ ...p, title: short }, ...list.filter((x) => x.ref !== p.ref)].slice(0, MAX);
}

export const newVisitorId = () => `v-${crypto.randomUUID()}`;

/** cross-idea lists show only this browser's ideas, plus the demo run and any idea opened by url.
 * a view filter, not access control: /?idea=<ref> still opens any idea. */
export function onlyMine<T extends { ref: string }>(groups: T[], projects: Project[], also: (string | null | undefined)[] = []): T[] {
  const keep = new Set([...projects.map((p) => p.ref), ...also.filter((r): r is string => !!r)]);
  return groups.filter((g) => keep.has(g.ref));
}
