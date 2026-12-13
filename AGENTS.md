# Startup Factory: how we work

Read this before any work. The product itself is described in `README.md`.

## Issues and pull requests
1. **Claim before you work.** Work only on open issues that are unassigned (or assigned to your human). Check open PRs and recent pushes first, then claim it and say so:
   ```bash
   gh issue list --state open && gh pr list --state open
   git fetch origin && git log --remotes=origin --since='1 hour ago' --oneline
   gh issue edit <N> --add-assignee @me && gh issue comment <N> --body "Claimed."
   ```
2. **Stay in your folders.**
   - Customer development: `workspace/`, `README.md`, submission material.
   - Engineering: `app/`, `components/`, `lib/`, `workers/`, `scripts/`, `demo-product/`, config.
   - `tests/acceptance/` is trusted. Change it only through an issue that says so.
   - If you must touch a teammate's file, keep it minimal and say so in the PR.
3. **One branch per issue**, `<N>-<slug>`, cut from the latest `main`.
   - If another agent shares the machine, use your own git worktree.
   - Rebase on `main` before pushing.
   - Agents' candidate branches are `sf/<taskId>` and only the worker creates them.
4. **Small PRs**, about 60 minutes of work each. Commits reference the issue: `feat(#N): …`, `fix(#N): …`.
5. **Done means proven.** Show real output, a URL or a screenshot for the issue's "Done when". Never claim an integration works until you ran it.
6. **PR to `main` with `Closes #N`.**
   - Before merging, `npx vitest run lib workers` and `npx next build` pass, and the PR is mergeable.
   - After merging, delete the branch and close superseded PRs with a pointer.
7. **Status comment at each checkpoint** (claimed, PR open, done), in 3 lines: done / evidence / next.
8. **Ask the human before anything irreversible**: merges to `main`, deleting data, posting publicly, changing deployment settings.

**Feature freeze at 4:00 PM PT.** After that, only fixes, clean demo runs, README and the video.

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
