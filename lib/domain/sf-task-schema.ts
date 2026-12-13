// #8 Board structured schema sf-task@1: JSON Schema twin of SfTaskMeta.
// A registered version is immutable on Board: change it by adding sf-task@2.
import { block, type Board } from '@vercel/board';
import { EXECUTABLE_TASK_TYPES, SfTaskMeta, TaskType, type SfTaskMeta as Meta } from './schemas';

export const SF_TASK_SCHEMA = {
  name: 'sf-task',
  version: 1,
  description: 'Startup Factory task metadata (domain, type, capability, knowledge, authorization, attempt).',
  schema: {
    type: 'object',
    required: ['domain', 'taskType', 'capability', 'knowledgePaths', 'knowledgeRevision', 'attempt'],
    properties: {
      domain: { enum: ['customer', 'product', 'engineering', 'verification'] },
      taskType: { enum: TaskType.options },
      capability: { type: 'string' },
      knowledgePaths: { type: 'array', items: { type: 'string' } },
      knowledgeRevision: { type: 'string' },
      authorizationRef: {
        type: 'object',
        required: ['hypothesisId', 'version'],
        properties: { hypothesisId: { type: 'string' }, version: { type: 'integer' } },
      },
      attempt: { type: 'integer' },
    },
  },
} as const;

export const SF_TASK_ID = `${SF_TASK_SCHEMA.name}@${SF_TASK_SCHEMA.version}`;

export async function registerSfTaskSchema(b: Board) {
  return b.createSchema({ ...SF_TASK_SCHEMA, schema: SF_TASK_SCHEMA.schema as Record<string, unknown> });
}

/** Validate with zod first, then wrap as a Board block. Throws on invalid metadata. */
export function sfTaskBlock(meta: Meta) {
  return block(SF_TASK_ID, SfTaskMeta.parse(meta));
}

export const isExecutable = (t: TaskType) => (EXECUTABLE_TASK_TYPES as readonly string[]).includes(t);
