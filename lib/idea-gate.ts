// #40 who may post an idea on the public site. anyone can read the board; posting costs agent time
import { timingSafeEqual } from 'node:crypto';

export const ideaChatEnabled = () => process.env.SF_ENABLE_IDEA_CHAT !== 'false';
export const passcodeRequired = () => !!process.env.SF_DEMO_PASSCODE?.trim();
export const MAX_IDEAS = Number(process.env.SF_MAX_IDEAS ?? 5); // per server instance
export const MIN_GAP_MS = 60_000;

export function passcodeOk(given: unknown) {
  const want = process.env.SF_DEMO_PASSCODE?.trim();
  if (!want) return true;
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given.trim());
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** in memory, so it resets per instance. the passcode is the real gate */
export function createLimiter(max = MAX_IDEAS, gap = MIN_GAP_MS) {
  let count = 0;
  let last = -Infinity;
  return {
    check(now = Date.now()): string | null {
      if (count >= max) return `This demo has taken its ${max} ideas. Ask the team for a run.`;
      if (now - last < gap) return `The agents just got an idea. Try again in ${Math.ceil((gap - (now - last)) / 1000)} seconds.`;
      return null;
    },
    take(now = Date.now()) {
      count++;
      last = now;
    },
    undo() {
      count = Math.max(0, count - 1);
      last = -Infinity;
    },
  };
}
