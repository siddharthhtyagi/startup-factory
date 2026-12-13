// one Board name for workers, scripts and the dashboard (#39).
// SF_BOARD_NAME wins; BOARD_NAME is the older spelling; default keeps today's board.
export const boardName = () => process.env.SF_BOARD_NAME?.trim() || process.env.BOARD_NAME?.trim() || 'startup-factory';

// the dashboard shows one idea at a time (/?idea=<ref>). SF_DEMO_REF puts the seeded demo run
// under a fixed ref, so the scripted Incident Desk story has a stable URL.
export const DEMO_IDEA = "Incident Desk: help retail store teams act on the store incidents that matter, without wading through the ones they've already handled.";
export const demoTag = () => {
  const ref = process.env.SF_DEMO_REF?.trim();
  return ref ? `\n\nREF: ${ref}\nIDEA: ${DEMO_IDEA}` : '';
};
