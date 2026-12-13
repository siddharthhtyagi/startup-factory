# Live run, 2026-12-13 (real Vercel Board, Factory Droid, Vercel Sandbox)

| Run | What happened |
|---|---|
| `run-1.log` | Seed. researcher-1 wrote **H-1 v1** from Scenario A (E-A1..E-A4). customer-critic-1 judged it **SUPPORTED**, and the coordinator opened feature **I-1**. engineer-1 then failed on an id lookup bug (fixed in `fix(#13)`). |
| `run-2.log` | After `npm run requeue`: engineer-1 (Factory) pushed `sf/msg_c813…` @ **cffc9a1**, which only touched demo-product/. verifier-1 ran it in a Sandbox against main's trusted tests: **PASS**. I-1 is now AWAITING_APPROVAL. Report: `../verification/cffc9a1c134b3adcb5452cd81e6b67b9096e3d4e.json`. |
| `run-3.log` | Scenario B (E-B1..E-B3) was added and `npm run revise -- H-1` was run. The researcher wrote **H-1 v2**, which included the false-alarm explanation. The critic still judged it **SUPPORTED**, reading B as a separate problem. Nothing was blocked, which is correct, because the stale rule only fires on CONTRADICTED or REVISE. |
| `run-4.log` | E-B4 and E-B5 were added: target-segment voices saying a "hide reviewed" view was tried and didn't help. The researcher wrote **H-1 v3** and the critic returned **REVISE**. The coordinator blocked I-1: `authorization stale: H-1 v1 superseded by v3` (blocked from AWAITING_APPROVAL), and posted a founder decision to #decisions. |

`hypotheses/` and `issues/` hold the final records, which are written by `workers/store.ts`. They were moved here so `workspace/` starts clean for the next demo.
