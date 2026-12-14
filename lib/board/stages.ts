// the checklist each kind of task goes through. workers report "#n" when they reach stage n,
// and the sticky note drawer shows what is done and what is left
export const STAGES: Record<string, string[]> = {
  'competitor-research': ['Picked up', 'Read what the teams know', 'Find competitors and read their reviews', 'Pull out complaints as evidence', 'Save evidence'],
  'social-research': ['Picked up', 'Read what the teams know', 'Search Reddit, forums and social media', 'Judge the consensus', 'Save evidence'],
  'risk-research': ['Picked up', 'Read what the teams know', 'Look for reasons it fails', 'Rank the risks', 'Save evidence'],
  'market-research': ['Picked up', 'Read all research from both teams', 'Weigh the evidence like an investor', 'Decide if the problem is real', 'Hand off needs to test'],
  'product-strategy': ['Picked up', 'Read what customer dev knows', 'Sketch product bets', 'Find the riskiest assumptions', 'Send them to customer dev'],
  'product-scan': ['Picked up', 'Read what customer dev knows', 'Read the code', 'Plan the first version', 'Send questions to customer dev'],
  'product-plan': ['Picked up: every answer is in', 'Read customer development\'s answers', 'Plan the first version', 'Ready to build'],
  'idea-build': ['Picked up', 'Read the plan', 'Factory writes the code in its own folder', 'Pushed to its own branch', 'Tests run in a Vercel Sandbox'],
  'customer-question': ['Picked up', 'Read what both teams know', 'Research the answer', 'Reply to product dev'],
  'customer-research': ['Picked up', 'Read the evidence', 'Write the hypothesis and a feature', 'Hand to the critic'],
  'customer-critique': ['Picked up', 'Check the hypothesis against the evidence', 'Give a verdict', 'Open a feature or ask the founder'],
  engineering: ['Picked up', 'Read the code', 'Write the change', 'Commit the candidate'],
  'product-critique': ['Picked up', 'Read the candidate diff', 'Check each acceptance criterion', 'Approve or send back'],
  verification: ['Picked up', 'Clone the candidate', 'Run the trusted tests', 'Report the result'],
  founder: ['Waiting for the founder', 'Decided'],
  'founder-question': ['Waiting for your answer', 'Answered'],
  'builder-reply': ['Picked up', 'Read everything the agents found', 'Read the code', 'Reply to the founder'],
};

export const stagesFor = (capability?: string) => STAGES[capability ?? ''] ?? ['Picked up', 'Working', 'Done'];

/** a step line looks like "▸ #2 Search competitors" for a stage, or "▸ Reading: url" for detail */
export const STAGE_LINE = /^▸ #(\d+) ([\s\S]*)$/;
