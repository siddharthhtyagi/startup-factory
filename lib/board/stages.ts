// the checklist each kind of task goes through. workers report "#n" when they reach stage n,
// and the sticky note drawer shows what is done and what is left
export const STAGES: Record<string, string[]> = {
  'market-research': ['Picked up', 'Read what product dev knows', 'Search competitors, reviews and social posts', 'Decide if the problem is real', 'Save evidence and hand off'],
  'product-scan': ['Picked up', 'Read what customer dev knows', 'Read the code', 'Plan the first version', 'Send questions to customer dev'],
  'customer-question': ['Picked up', 'Read what both teams know', 'Research the answer', 'Reply to product dev'],
  'customer-research': ['Picked up', 'Read the evidence', 'Write the hypothesis and a feature', 'Hand to the critic'],
  'customer-critique': ['Picked up', 'Check the hypothesis against the evidence', 'Give a verdict', 'Open a feature or ask the founder'],
  engineering: ['Picked up', 'Read the code', 'Write the change', 'Commit the candidate'],
  verification: ['Picked up', 'Clone the candidate', 'Run the trusted tests', 'Report the result'],
  founder: ['Waiting for the founder', 'Decided'],
};

export const stagesFor = (capability?: string) => STAGES[capability ?? ''] ?? ['Picked up', 'Working', 'Done'];

/** a step line looks like "▸ #2 Search competitors" for a stage, or "▸ Reading: url" for detail */
export const STAGE_LINE = /^▸ #(\d+) ([\s\S]*)$/;
