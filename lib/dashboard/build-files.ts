// #76 a finished build names its folder and branch in its result; these turn that into
// links to browse its files and to try the app it built, served from its own branch
export type Build = { dir: string; branch: string };

export function buildOf(result: string): Build | null {
  const m = result.match(/in (builds\/[\w.-]+\/) on (sf\/[\w.-]+)/);
  return m ? { dir: m[1], branch: m[2] } : null;
}

// branch names hold a slash, so the url segment swaps it for a tilde
export const branchSeg = (branch: string) => branch.replace(/\//g, '~');
export const segBranch = (seg: string) => seg.replace(/~/g, '/');

export const tryUrl = (b: Build, file = 'index.html') => `/try/${branchSeg(b.branch)}/${b.dir}${file}`;

/** only agent build branches and build folders, never anything else in the repo */
export const allowed = (branch: string, path: string) =>
  /^sf\/[\w.-]+$/.test(branch) && /^builds\/[\w.-]+\/[\w./-]*$/.test(path) && !path.includes('..');

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  md: 'text/plain; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  txt: 'text/plain; charset=utf-8',
};
export const typeOf = (path: string) => TYPES[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'text/plain; charset=utf-8';
