// #35 orchestrator for a founder's idea. deterministic: the agents propose, these rules decide what happens next
import { getTarget } from '../target';
import type { CreateTask } from './actions';
import type { SfTaskMeta } from '../domain/schemas';

export const MAX_QUESTIONS = 4; // per agent that asks
export const MAX_NEEDS = 3; // hypotheses tested per idea

const task = (t: Omit<CreateTask, 'kind'>): CreateTask => ({ kind: 'createTask', ...t });
const tail = (ideaId: string, idea: string, extra = '') => `\n\nREF: ${ideaId}\nIDEA: ${idea}${extra}`;
const meta = (domain: SfTaskMeta['domain'], taskType: SfTaskMeta['taskType'], capability: string, revision: string, paths: string[]): SfTaskMeta => ({
  domain,
  taskType,
  capability,
  knowledgePaths: paths,
  knowledgeRevision: revision,
  attempt: 0,
});
const CUSTOMER = ['workspace/customer-development/'];

/** customer research angles that run in parallel, each its own agent */
export const RESEARCH = [
  { capability: 'competitor-research', title: 'Find competitors and what their reviews complain about' },
  { capability: 'social-research', title: 'Check Reddit, forums and social media: do people have this problem?' },
  { capability: 'risk-research', title: "Devil's advocate: why would this idea fail?" },
] as const;

/** a new idea fans out to both teams at once. needs that name another task's id wait for it */
export function onIdea(input: { ideaId: string; text: string; revision: string }): CreateTask[] {
  const idea = input.text.trim();
  const { ideaId, revision } = input;
  const research = RESEARCH.map((r) =>
    task({
      id: `${r.capability}:${ideaId}`,
      channel: 'customer-development',
      text: `${r.title}${tail(ideaId, idea)}`,
      labels: { capability: r.capability, step: 'research' },
      meta: meta('customer', 'CUSTOMER_RESEARCH', r.capability, revision, CUSTOMER),
    }),
  );
  return [
    ...research,
    task({
      id: `market-research:${ideaId}`,
      channel: 'customer-development',
      text: `Weigh all the research: is the problem real, and what needs are worth testing?${tail(ideaId, idea)}`,
      labels: { capability: 'market-research', step: 'synthesis' },
      needs: research.map((r) => r.id),
      meta: meta('customer', 'CUSTOMER_RESEARCH', 'market-research', revision, CUSTOMER),
    }),
    task({
      id: `product-scan:${ideaId}`,
      channel: 'product-development',
      text: `Read the product and list what customers must tell us before we build${tail(ideaId, idea)}`,
      labels: { capability: 'product-scan', step: 'scan' },
      meta: meta('product', 'PRODUCT_CRITIQUE', 'product-scan', revision, [getTarget().product_path]),
    }),
    task({
      id: `product-strategy:${ideaId}`,
      channel: 'product-development',
      text: `Sketch product bets and the riskiest assumptions behind them${tail(ideaId, idea)}`,
      labels: { capability: 'product-strategy', step: 'strategy' },
      meta: meta('product', 'STRATEGY_EVALUATION', 'product-strategy', revision, [getTarget().product_path]),
    }),
  ];
}

/** synthesis found real needs: test each one as its own hypothesis */
export function onMarketResearch(input: { ideaId: string; idea: string; evidenceIds: string[]; needs?: string[]; revision: string; researchTaskId: string }): CreateTask[] {
  if (!input.evidenceIds.length) return [];
  const needs = (input.needs ?? []).map((n) => n.trim()).filter(Boolean).slice(0, MAX_NEEDS);
  return (needs.length ? needs : ['']).map((need, i) =>
    task({
      id: `hypothesis:${input.ideaId}:${i}`,
      channel: 'customer-development',
      text: `Turn the evidence into a hypothesis${need ? `\nFocus: ${need}` : ''}\nEvidence: ${input.evidenceIds.join(', ')}${tail(input.ideaId, input.idea)}`,
      labels: { capability: 'customer-research', step: 'hypothesis' },
      meta: meta('customer', 'GENERATE_HYPOTHESIS', 'customer-research', input.revision, CUSTOMER),
    }),
  );
}

/** product has questions only customers can answer: send them to customer development */
export function onProductScan(input: { ideaId: string; idea: string; questions: string[]; revision: string; scanTaskId: string; from?: string }): CreateTask[] {
  const from = input.from ?? 'scan';
  const questions = input.questions
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, MAX_QUESTIONS)
    .map((q, i) =>
      task({
        id: `question:${input.ideaId}:${from}:${i}`,
        channel: 'customer-development',
        text: `Product development asks: ${q}${tail(input.ideaId, input.idea, `\nRE: ${input.scanTaskId}`)}`,
        labels: { capability: 'customer-question', step: 'question' },
        meta: meta('customer', 'CUSTOMER_RESEARCH', 'customer-question', input.revision, CUSTOMER),
      }),
    );
  if (!questions.length) return [];
  // #41 product's next step waits on the Board until customer development has answered every question
  const plan = task({
    id: `product-plan:${input.ideaId}:${from}`,
    channel: 'product-development',
    text: `Plan the first version with customer development's answers${tail(input.ideaId, input.idea, `\nRE: ${input.scanTaskId}`)}`,
    labels: { capability: 'product-plan', step: 'plan' },
    needs: questions.map((q) => q.id),
    meta: meta('product', 'FEATURE', 'product-plan', input.revision, [getTarget().product_path]),
  });
  return [...questions, plan];
}

/** #77 agents ask the founder directly; the answer becomes context for every later agent */
export function onFounderQuestions(input: { ideaId: string; idea: string; agent: string; questions: string[]; revision: string }): CreateTask[] {
  return input.questions
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, 2)
    .map((q, i) =>
      task({
        id: `ask:${input.ideaId}:${input.agent}:${i}`,
        channel: 'decisions',
        text: `${input.agent} asks you: ${q}${tail(input.ideaId, input.idea)}`,
        labels: { capability: 'founder-question', step: 'ask' },
        meta: meta('customer', 'CUSTOMER_RESEARCH', 'founder-question', input.revision, CUSTOMER),
      }),
    );
}

/** #77 one founder message in the build chat: the engineer owes a reply on that thread */
export function onBuildMessage(input: { ideaId: string; idea: string; threadId: string; revision: string; n: number }): CreateTask {
  return task({
    id: `build-reply:${input.ideaId}:${input.n}`,
    channel: 'product-development',
    text: `Reply to the founder in the build chat${tail(input.ideaId, input.idea, `\nRE: ${input.threadId}`)}`,
    labels: { capability: 'builder-reply', step: 'chat' },
    meta: meta('product', 'FEATURE', 'builder-reply', input.revision, [getTarget().product_path]),
  });
}

/** #76 every idea gets built: its own folder, so ideas never touch each other's code */
export const buildPath = (ideaId: string) => `builds/${ideaId.replace(/[^\w.-]+/g, '-')}/`;

/** #76 once product has a plan, engineering builds its first version from it */
export function onPlan(input: { ideaId: string; idea: string; plan: string; revision: string; planTaskId: string }): CreateTask[] {
  const plan = input.plan.trim();
  if (!plan) return [];
  return [
    task({
      id: `idea-build:${input.ideaId}`,
      channel: 'product-development',
      text: `Build the first version in ${buildPath(input.ideaId)}\n\nPlan: ${plan}${tail(input.ideaId, input.idea, `\nRE: ${input.planTaskId}`)}`,
      labels: { capability: 'idea-build', step: 'build' },
      meta: meta('product', 'FEATURE', 'idea-build', input.revision, [buildPath(input.ideaId)]),
    }),
  ];
}

export const planOf = (text: string) => text.match(/\nPlan: ([\s\S]*?)(?=\n\nREF: |$)/)?.[1]?.trim() ?? '';

// tasks carry the idea as REF and IDEA lines, so any worker can follow the thread of one idea
export const ideaOf = (text: string) => text.match(/\nIDEA: ([\s\S]*?)(?=\nRE: |\n\n```|$)/)?.[1]?.trim() ?? '';
export const refOf = (text: string) => text.match(/^REF: (\S+)/m)?.[1] ?? `idea-${Date.now().toString(36)}`;
export const focusOf = (text: string) => text.match(/^Focus: (.*)$/m)?.[1]?.trim() ?? '';
