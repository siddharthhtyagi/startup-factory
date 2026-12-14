# Startup Factory

A small "company" of AI agents takes customer evidence all the way to a verified code change. A deterministic coordinator decides what happens next, and none of the decisions are made by an LLM. Every hypothesis, task, commit and test result can be traced, and a feature stops being authorized as soon as the evidence behind it changes.

Built for the Vercel × Factory × Orion **"Sleigh the Backlog"** hackathon, 2026-12-13.

**Live dashboard:** https://startup-factory-mocha.vercel.app

**Team:** Donovan ([@Donnieboi03](https://github.com/Donnieboi03)) · Siddharth ([@siddharthhtyagi](https://github.com/siddharthhtyagi)) · [@ks3cured](https://github.com/ks3cured)

## Try the live demo

There are two ways in:

- **See a completed run.** Click **See a completed run →** under the idea box on the home page. It opens the Incident Desk run: the filter feature verified in a Sandbox, then blocked as stale when new evidence arrived, with the decision waiting in **Needs you**.
- **Start fresh.** Open https://startup-factory-mocha.vercel.app and describe an idea, for example: *"A tool that helps restaurant owners see which menu items lose money once ingredient prices change."* The coordinator posts research tasks right away, and agents claim them as sticky notes: market research, competitors, reviews and forums, then a hypothesis and its critique. Each note shows the agent, the searches it ran and the sites it opened. A validated idea gets a plan and a first build in `builds/<idea>/`, tested in a Sandbox; failing or missing tests land in **Needs you**.

Notes:
- Ideas you submit are visible to everyone on this site (they're listed on **Tasks done**).
- If the page asks for a demo passcode, or says the idea chat is off, use the completed-run link instead. Submissions are capped per minute.
- The agent workers run on a team laptop that stays on through judging (see *Known limitations*). The video shows a full run end to end.

## Run the tests

```bash
npx vitest run lib workers
```

That's the coordinator, schemas, engineering, verification, budget and merge-gate tests, and all of them pass on `main` (181 tests). `npm test` also runs `tests/acceptance/`, the **trusted acceptance tests** the verifier copies from `main` into the Sandbox. On `main` they fail on purpose (3 tests): the feature they check is written by the engineer agent on its own `sf/*` branch, so it only exists there.

## What it does and who it helps

It's for founders and small product teams who want agents to do real work without losing track of *why* the work is being done.

1. **Customer development.** `researcher-1` reads customer evidence and writes a testable hypothesis. `customer-critic-1` (never the same agent that wrote it) judges whether the evidence supports it.
2. **Product development.** A supported hypothesis authorizes a feature. `engineer-1` runs a Factory Droid in a git worktree that is limited to `demo-product/`. The commit goes to its own branch, `sf/<taskId>`.
3. **Verification.** `verifier-1` runs the candidate commit in a Vercel Sandbox against **trusted tests taken from `main`**, so the coding agent can't pass by weakening the tests.
4. **Decisions.** If new evidence produces a newer hypothesis version, every candidate built on the old version is blocked with the message `authorization stale: H-x v1 superseded by v2`. The founder then decides in the dashboard's decision inbox.

### Added on hackathon night

- **Product critic** (`product-critic-1`, never the engineer that wrote the code) reviews each candidate against the issue's own acceptance criteria before the Sandbox run. Rejections send the work back with findings. After 3 failed attempts the issue goes to the founder with every attempt's commit, findings and test failures.
- **The verdict is computed in code** (`lib/verification/verdict.ts`). The verifier agent only maps criteria to tests and writes the founder summary; `VERIFIED` needs a passing run on the exact SHA, every criterion covered by a trusted test, and the critic's approval of that SHA.
- **Auto-merge gate** (`lib/coordinator/merge.ts`). A candidate may merge into the `product` integration branch (never `main`) only if its authorization is still current, the critic approved, the verdict is `VERIFIED` for that SHA, the diff stays in the product folder, and the issue is under its attempt cap. Otherwise it is refused, with every failed gate listed, and the founder decides. The merge itself is tested against real local git repos; no live run has merged into `product` yet.
- **Target config.** The product folder, acceptance folder and integration branch come from `workspace/company/company.md`, not hardcoded paths.
- **Prompts live in `prompts/*.md`.** Evidence is treated as data, not instructions. Hypothesis IDs are assigned in code. `SUPPORTED` needs at least two independent sources, which is also enforced in code.
- **Strategist** (`strategist-1`) advises on stale authorizations. Its advice is only ever a founder decision, never a state change.
- **Every validated idea gets built** (#76): a plan, then a Factory build in `builds/<idea>/` on its own `sf/*` branch, tested in a Sandbox.
- **Proof of work on every note:** the searches an agent ran, the sites it opened and the files it wrote.
- **Lease recovery:** a killed worker's task is reclaimed by another profile (`scripts/lease-demo.ts`).

The coordinator (`lib/coordinator/`) is plain TypeScript. Agents propose things, and the coordinator's rules turn those proposals into the next tasks, blocks and decision requests.

## What the sponsors' tools did

| | Used for | Code |
|---|---|---|
| **Vercel Board** | The shared task list for every agent: the 4 channels (`customer-development`, `product-development`, `verification`, `decisions`), claiming tasks with leases, the structured task schema `sf-task@1`, blocking and unblocking | `workers/apply.ts`, `workers/runner.ts`, `lib/domain/sf-task-schema.ts` |
| **Vercel Sandbox** | A clean place to verify a candidate. It clones the candidate branch, checks out the exact SHA, swaps `tests/` and `vitest.config.ts` for main's copy, and runs the acceptance tests and product tests | `lib/verification/verify.ts` |
| **Vercel deployment** | Hosts the founder dashboard (Next.js): a live trace of evidence → hypothesis → task → commit → test, plus the decision inbox. Only `main` deploys; `sf/*` agent branches never do (`vercel.json`) | `app/`, `lib/dashboard/` |
| **Factory Droid SDK** | Every agent's "brain". There's one Droid session per Board task. For research and critique it reads the evidence and returns JSON. For engineering it edits code in the worktree, running in a child process whose environment contains **only** `FACTORY_API_KEY` | `workers/droid.ts`, `lib/engineering/` |

## Sample input (Scenario A)

All evidence is synthetic and labelled `synthetic: true`. It's in `workspace/customer-development/evidence/`:

> **E-A1** (retail store managers): Every morning I open the incident list and reread things I already handled, because reviewed and new incidents are mixed together.
>
> **E-A2** (retail shift leads): When the list gets long I miss incidents nobody has looked at yet. A cooler alarm sat for a day because it was buried under ones we had closed.

E-A3 and E-A4 are in the same folder. Scenario B, which contradicts A ("the alerts are wrong, not hard to filter"), is held back in `scenario-b/` and drives the stale-authorization demo. The acceptance criteria are in `workspace/product-development/acceptance/filter-incidents.md`.

## Reproduce

You need Node 22+, the Vercel CLI, and a Factory API key.

```bash
npm install
vercel link && vercel env pull .env.local
```

Then add `FACTORY_API_KEY=` to `.env.local`. The key comes from Factory settings → API keys. `vercel env pull` overwrites the file, so pull first and add the key afterwards.

**1. Check each integration on its own:**
```bash
npm run smoke:board
```
```bash
npm run smoke:sandbox
```
```bash
npm run smoke:factory
```

**2. Unit tests for the coordinator rules, schemas, engineering and verification:**
```bash
npm run test:unit
```

**3. Run the factory.** The worker runs locally. Seed a research task, then let every profile claim work:
```bash
npm run worker -- --seed --watch
```

**4. Watch it in the dashboard:**
```bash
npm run dev
```

**5. The engineering and verification steps on their own** :
```bash
npm run engineer -- my-task-1
```
```bash
npm run verify -- sf/my-task-1 <sha>
```

**6. Stale authorization:** add the contradicting evidence, ask for a new hypothesis version (`npm run revise -- H-1`), then run the worker again:
```bash
cp workspace/customer-development/scenario-b/*.md workspace/customer-development/evidence/
```

## Expected result

- **Research → critique.** A hypothesis like "store teams can't tell new incidents from reviewed ones" is created and judged `SUPPORTED`. It is saved to `workspace/customer-development/hypotheses/`.
- **Engineering.** Factory adds `filterIncidents(incidents, { reviewed })` to `demo-product/` on branch `sf/<taskId>`, committed by `engineer-1`. A diff that touches anything outside `demo-product/` is rejected and never pushed.
- **Verification.** In our runs, the Sandbox printed `trusted tests, vitest.config.ts from main @ 72aca00…`, then `Tests 3 passed (3)` and `pass 8 / fail 0`, which is a **PASS**. We also ran a deliberately broken candidate that weakened the test to always pass. Main's test ran instead and the candidate **FAILED** with `1 failed | 2 passed (3)`. Both reports are in `workspace/artifacts/verification/`.
- **Stale authorization.** After Scenario B is added (`cp …scenario-b/*.md …evidence/` then `npm run revise -- H-1`), the researcher writes a new version of H-1. In our live run the critic kept v2 SUPPORTED (it weighed E-B1..E-B3 as a separate problem) and returned REVISE on v3 once E-B4/E-B5 were in; the verified filter candidate was then blocked with `authorization stale: H-1 v1 superseded by v3`, and a decision ("re-authorize or reject?") appears in the dashboard's inbox.

## Sponsor challenges

**Vercel Board: intake → claim → handoff → checked result.** An idea typed on the site becomes Board tasks on `customer-development`. Profiles claim them with leases, hand off across channels (customer → product → verification → decisions), and a deterministic coordinator checks every result before creating the next task. A killed worker's lease expires and another profile picks the task up.

**Factory: real work, independently checked.** Factory Droids do the research and write the code. Their output is never trusted on its own:
- a different critic judges each hypothesis, and code enforces two independent sources for `SUPPORTED`;
- a product critic reviews each candidate against the issue's acceptance criteria;
- the Sandbox runs the candidate against trusted tests copied from `main`, and the verdict is computed in code.

The proof: candidate `4f15759` ("deliberately broken candidate + weakened test") weakened its own test to always pass. The Sandbox ran main's test instead and it **FAILED** (`workspace/artifacts/verification/4f157591….json`).

## Roadmap

Every idea gets a git-versioned knowledge base: customer evidence, hypotheses, decisions and code, all in one repo. Today it's our team's repo; next, each founder gets their own. (Today the worker writes knowledge to its own `workspace/` folder and we commit snapshots by hand; automatic pushes and per-founder repos are next.)

- [#67](https://github.com/siddharthhtyagi/startup-factory/issues/67) A new repo per idea, created only with the founder's approval.
- [#63](https://github.com/siddharthhtyagi/startup-factory/issues/63) Connect any GitHub repo, so agents open pull requests on your real codebase.
- [#69](https://github.com/siddharthhtyagi/startup-factory/issues/69) Hosted workers, so nothing depends on a team laptop.
- [#65](https://github.com/siddharthhtyagi/startup-factory/issues/65) Scheduled sweeps that catch stuck and stale work without anyone watching.
- [#68](https://github.com/siddharthhtyagi/startup-factory/issues/68) Budgets, duplicate merging and loop limits per idea.

## Known limitations

- **The worker runs locally** (`npm run worker`). The deployed dashboard only reads the Board and has no GitHub write token, so agent branches are pushed from the worker's machine. Knowledge files are written to that machine's `workspace/` folder; only the snapshots in `workspace/artifacts/` are committed.
- **Registering the Board schema needs "manage" permission at `*`.** The project's OIDC token can't do that, so `npm run board:schemas` has to run as a logged-in Vercel user. The worker falls back to plain JSON when registration is refused.
- **Only one feature (filter by reviewed state) and one product** (`demo-product/`) have been exercised end to end. These task types aren't implemented and exist only as enum values: speculative execution, adaptive scheduling.
- **The Incident Desk demo evidence is synthetic.** Ideas typed on the site use real web research; search timeouts and blocked pages are reported in the notes.
- **One connected product per company.** Feature work for the main demo goes into `demo-product/`; other ideas build into `builds/<idea>/` in this repo, not their own repo yet (#63/#67).
- **A build without trusted acceptance tests isn't independently verified.** It lands in **Needs you** instead of passing.
- Board task results are capped at 1000 characters. Full test output is saved to `workspace/artifacts/verification/<sha>.json`.
