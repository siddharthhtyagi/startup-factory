import { qaFreeAccount, releaseViolations } from './freeTier.ts';

const problems = [...releaseViolations(), ...qaFreeAccount().map((id) => `free account cannot use pledged feature ${id}`)];
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('free-tier pledge check passed');
