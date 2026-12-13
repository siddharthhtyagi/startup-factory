// #5 Sandbox smoke test: clone the target repo in a Vercel Sandbox, run the product's tests.
// Auth: VERCEL_OIDC_TOKEN from `vercel link && vercel env pull .env.local`.
// Private repo: set GITHUB_TOKEN (read-only, Contents: read) in .env.local.
// Run: npm run smoke:sandbox [-- <revision>]
import { resolve } from 'node:path';
import { Sandbox } from '@vercel/sandbox';
import { cloneDir } from '../lib/verification/verify';
import { getTarget, productDir, repoUrl } from '../lib/target';

const target = getTarget(resolve(import.meta.dirname, '..'));
const url = process.env.SF_REPO_URL ?? repoUrl(target);
const revision = process.argv[2]; // optional branch/sha
const token = process.env.GITHUB_TOKEN?.trim();

const source = token
  ? { type: 'git' as const, url, username: 'x-access-token', password: token, depth: 1, ...(revision && { revision }) }
  : { type: 'git' as const, url, depth: 1, ...(revision && { revision }) };

console.log(`creating sandbox from ${url}${revision ? `@${revision}` : ''} (${token ? 'token' : 'public'})`);
const sandbox = await Sandbox.create({ source, timeout: 5 * 60 * 1000 });

try {
  const run = async (script: string) => {
    const r = await sandbox.runCommand({ cmd: 'bash', args: ['-c', script], cwd: cloneDir(url).replace(/^\/vercel\//, '') });
    const out = await r.output('both');
    console.log(`\n$ ${script}\nexit=${r.exitCode}\n${out}`);
    return r.exitCode;
  };
  await run('node -v && git log -1 --format=%H');
  const exit = await run(`cd ${productDir(target)} && npm ci && npm test`);
  console.log(exit === 0 ? 'OK: tests ran in a real sandbox' : `tests exited ${exit}`);
  process.exitCode = exit;
} finally {
  await sandbox.stop();
  console.log('sandbox stopped');
}
