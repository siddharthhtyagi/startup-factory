// #35 orchestrator for a founder's idea. deterministic: the agents propose, these rules decide what happens next
import { getTarget } from '../target';
import type { CreateTask } from './actions';

export const MAX_QUESTIONS = 2;

const task = (t: Omit<CreateTask, 'kind'>): CreateTask => ({ kind: 'createTask', ...t });

/** a new idea fans out to both teams at once */
export function onIdea(input: { ideaId: string; text: string; revision: string }): CreateTask[] {
  const idea = input.text.trim();
  return [
    task({
      id: `market:${input.ideaId}`,
      channel: 'customer-development',
      text: `Market research for the founder's idea\n\nREF: ${input.ideaId}\nIDEA: ${idea}`,
      labels: { capability: 'market-research', step: 'research' },
      meta: {
        domain: 'customer',
        taskType: 'CUSTOMER_RESEARCH',
        capability: 'market-research',
        knowledgePaths: ['workspace/customer-development/'],
        knowledgeRevision: input.revision,
        attempt: 0,
      },
    }),
    task({
      id: `scan:${input.ideaId}`,
      channel: 'product-development',
      text: `Read the product and list what customers must tell us before we build\n\nREF: ${input.ideaId}\nIDEA: ${idea}`,
      labels: { capability: 'product-scan', step: 'scan' },
      meta: {
        domain: 'product',
        taskType: 'PRODUCT_CRITIQUE',
        capability: 'product-scan',
        knowledgePaths: [getTarget().product_path],
        knowledgeRevision: input.revision,
        attempt: 0,
      },
    }),
  ];
}

/** customer evidence is in: ask for a hypothesis built on it */
export function onMarketResearch(input: { ideaId: string; idea: string; evidenceIds: string[]; revision: string; researchTaskId: string }): CreateTask[] {
  if (!input.evidenceIds.length) return [];
  return [
    task({
      id: `hypothesis:${input.ideaId}`,
      channel: 'customer-development',
      text: `Turn the evidence into a hypothesis\nEvidence: ${input.evidenceIds.join(', ')}\n\nREF: ${input.ideaId}\nIDEA: ${input.idea}`,
      labels: { capability: 'customer-research', step: 'hypothesis' },
      needs: [input.researchTaskId],
      meta: {
        domain: 'customer',
        taskType: 'GENERATE_HYPOTHESIS',
        capability: 'customer-research',
        knowledgePaths: ['workspace/customer-development/'],
        knowledgeRevision: input.revision,
        attempt: 0,
      },
    }),
  ];
}

/** product has questions only customers can answer: send them to customer development */
export function onProductScan(input: { ideaId: string; idea: string; questions: string[]; revision: string; scanTaskId: string }): CreateTask[] {
  return input.questions
    .map((q) => q.trim())
    .filter(Boolean)
    .slice(0, MAX_QUESTIONS)
    .map((q, i) =>
      task({
        id: `question:${input.ideaId}:${i}`,
        channel: 'customer-development',
        text: `Product development asks: ${q}\n\nREF: ${input.ideaId}\nIDEA: ${input.idea}\nRE: ${input.scanTaskId}`,
        labels: { capability: 'customer-question', step: 'question' },
        meta: {
          domain: 'customer',
          taskType: 'CUSTOMER_RESEARCH',
          capability: 'customer-question',
          knowledgePaths: ['workspace/customer-development/'],
          knowledgeRevision: input.revision,
          attempt: 0,
        },
      }),
    );
}

// tasks carry the idea as REF and IDEA lines, so any worker can follow the thread of one idea
export const ideaOf = (text: string) => text.match(/\nIDEA: ([\s\S]*?)(?=\nRE: |\n\n```|$)/)?.[1]?.trim() ?? '';
export const refOf = (text: string) => text.match(/^REF: (\S+)/m)?.[1] ?? `idea-${Date.now().toString(36)}`;
