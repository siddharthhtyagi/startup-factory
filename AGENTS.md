# Startup Factory: how we work

Read this before any work. The product itself is described in `README.md`.

## Issues and pull requests
1. **Check before you start.** Look at open issues, open PRs and recent pushes. Don't take an issue that has an assignee or an open PR.
   ```bash
   gh issue list --state open
   gh pr list --state open
   git fetch origin && git log --remotes=origin --since='1 hour ago' --oneline
   ```
2. **Claim it.** `gh issue edit <N> --add-assignee @me`. One person per issue.
3. **One branch per issue**, cut from the latest `main`: `issue/<N>-<short-slug>`. Agents' candidate branches are `sf/<taskId>` and are created only by the worker.
4. **Stay in your folders.** Only touch files the issue needs. If you must edit a teammate's file, keep the change minimal and say so in the PR.
5. **Commit small, reference the issue**: `feat(#N): …`, `fix(#N): …`, `docs(#N): …`. Push often.
6. **Prove "Done when".** Every issue has a "Done when" line. The PR shows the real output that proves it (test run, live Board run, screenshot). Never claim an integration works until you ran it.
7. **Open a PR to `main`** with `Closes #N`, what changed, and the evidence. Before merging: `npx vitest run lib workers` and `npx next build` pass, and the PR is mergeable. If `main` moved, merge or rebase it in and re-run both.
8. **After merge:** delete the branch, and close superseded PRs with a note pointing at the one that landed.
9. **Status after each issue**, in 3 lines: done / evidence / next.

## Secrets
Never paste secrets into chat, code, issues or logs. Name the variable and where to get it, and put the value in `.env.local` (git-ignored). Only `.env.example` is committed. The deployed app has no GitHub write token.

## Architecture decisions (don't relitigate)
- The coordinator is deterministic TypeScript, with no LLM. Unit-test its transitions with vitest.
- The Vercel Board holds task state. Git (`workspace/`) holds knowledge: evidence, hypotheses, issues and reports.
- The worker runs locally (`npm run worker`). Profiles: `researcher-1`, `customer-critic-1`, `engineer-1`, `verifier-1`. The critic never reviews its own output.
- Channels: `customer-development`, `product-development`, `verification`, `decisions`.
- Factory runs in a worktree with cwd `demo-product/` and only `FACTORY_API_KEY` in its env. Any diff outside `demo-product/` is rejected.
- The Sandbox verifies the exact candidate SHA with `tests/` and `vitest.config.ts` taken from `main`.
- Stale message format: `authorization stale: H-x v1 superseded by v2`.
- Board name comes from `SF_BOARD_NAME`. `SF_DEMO_REF` tags the scripted demo run so it shows at `/?idea=<ref>`.

## Out of scope unless an issue asks for it
Natural-language instruction intake, a product critic, 21st.dev, GitHub PR automation by agents, a database, task types beyond GENERATE_HYPOTHESIS / CRITIQUE_HYPOTHESIS / FEATURE / VERIFY (plus the idea-chat tasks from #35), speculative execution, and adaptive scheduling.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
