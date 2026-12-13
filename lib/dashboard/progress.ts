// what is done and what is left on one sticky note, from the steps its agent posted
import { STAGE_LINE, stagesFor } from '../board/stages';

export type Step = { id: string; text: string; at: string };
export type StageStatus = 'done' | 'current' | 'left' | 'failed';
export type StageView = { label: string; status: StageStatus; at?: string; details: string[] };
export type Progress = { stages: StageView[]; done: number; total: number; percent: number };

export function progress(capability: string, state: string, steps: Step[]): Progress {
  const labels = stagesFor(capability);
  const stages: StageView[] = labels.map((label) => ({ label, status: 'left', details: [] }));
  let reached = -1;

  for (const s of steps) {
    const m = s.text.match(STAGE_LINE);
    if (m) {
      reached = Math.max(reached, Math.min(Number(m[1]), labels.length - 1));
      stages[reached].at ??= s.at;
    } else if (s.text.startsWith('▸') && reached >= 0) {
      stages[reached].details.push(s.text.replace(/^▸\s*/, ''));
    }
  }

  const finished = state === 'completed';
  stages.forEach((st, i) => {
    if (finished) st.status = 'done';
    else if (i < reached) st.status = 'done';
    else if (i === reached) st.status = state === 'failed' ? 'failed' : state === 'claimed' ? 'current' : 'done';
  });
  // a claimed task whose agent has not posted yet is still on its first stage
  if (state === 'claimed' && reached < 0) stages[0].status = 'current';

  const done = stages.filter((s) => s.status === 'done').length;
  const total = stages.length;
  return { stages, done, total, percent: Math.round((done / total) * 100) };
}
