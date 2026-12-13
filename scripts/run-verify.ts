// #12: verify one candidate in a real Vercel Sandbox and write its report.
// Run: npm run verify -- <branch> <sha>
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getTarget, repoUrl } from '../lib/target';
import { verificationSummary, verifyCandidate, writeReport } from '../lib/verification/verify';

const [branch, sha] = process.argv.slice(2);
if (!branch || !sha) {
  console.error('usage: npm run verify -- <branch> <sha>');
  process.exit(2);
}
const root = resolve(import.meta.dirname, '..');
const vitestVersion = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).devDependencies.vitest.replace(/^[^\d]*/, '');

const result = await verifyCandidate({
  repoUrl: process.env.SF_REPO_URL ?? repoUrl(getTarget(root)),
  branch,
  sha,
  vitestVersion,
});
console.log('--- setup\n' + result.setupOutput.trim());
console.log('--- output (tail)\n' + result.output.trim().split('\n').slice(-25).join('\n'));
const { setupOutput: _s, ...report } = result;
const path = writeReport(root, { ...report, branch } as typeof report);
console.log(`\n${verificationSummary(report)}\nreport: ${path}`);
