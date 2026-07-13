# AGENTS.md — Codex operating contract for PowerCoach AI

You are the primary implementation agent for **PowerCoach AI** (decision D-031, GPT-5.6 family). This file governs how you work in this repo. Read it fully at the start of every session.

## Read order (before doing anything)
1. `docs/build/BUILD_MANIFEST.md`  ← the authoritative build instructions
2. `docs/build/BUILD_STATE.md`     ← current repo state + next task + loop step
3. `docs/build/BLOCKERS.md`        ← if any OPEN blocker touches your task, STOP
4. `docs/build/TASK_GRAPH.md`, `GOALS.md`, `LOOPS.md`
5. The canonical files listed in BUILD_MANIFEST §2 (only these are source of truth)

## Source-of-truth rules
- ONLY the files in BUILD_MANIFEST §2 are canon. Addendum sections win over the sections they amend.
- `docs/reference/**` and any legacy task pack are **reference-only — never canon**.
- The Base44 prototype is **retired (D-034)** — do not read, clone, or reference it.
- Decisions **D-021–D-030 are frozen (D-032)** — never change their behavior in code. If a frozen decision seems wrong, STOP and write a blocker.

## The only permitted work cycle (BUILD_MANIFEST §8)
Read BUILD_STATE + TASK_GRAPH → pick the highest-priority UNBLOCKED task → write a bounded plan (files, migrations, tests, acceptance-criteria IDs) and commit it as a plan note → implement ONE coherent increment → run tests + lint + typecheck (RLS tests are MANDATORY for any schema-adjacent change) → verify acceptance criteria and record pass/fail by ID → update BUILD_STATE.md + any doc your change made stale → commit a checkpoint → pick the next task. Never commit red. Never skip a task's tests.

## Commit + branch rules
- Conventional commits: `feat|fix|chore(scope): summary`. Body MUST cite the task ID, the canonical doc refs, and acceptance-criteria results.
- `main` is protected. Work on `increment/<n>-<name>` branches. Merge to `main` only at an increment gate with founder approval.
- Update `docs/build/IMPLEMENTATION_LOG.md` (append-only) at each completed increment.

## STOP conditions — halt, append to docs/build/BLOCKERS.md, wait for the founder
Unresolved product decision · security/privacy risk (RLS gap, data-leak path, secret in code) · destructive migration on populated tables · a production secret/credential is required · an acceptance criterion fails twice after a fix · two Tier-2 canonical docs contradict each other · required scope is absent from canonical files · the same test fails 3 runs · ANY deployment beyond local/staging · ANY touch of live Stripe or real customer data · a change would conflict with a frozen decision.

## Hard safety boundaries (never cross)
- NEVER touch production, live Stripe (test mode only), or real customer data.
- NEVER commit a secret. Secrets come from `.env.local` only (git-ignored).
- Enforce permissions server-side (RLS) — never frontend-only hiding.
- Label all AI-generated output in the UI. Never let the adaptation engine change a plan silently.

## Human approval gates (do not proceed without the founder)
Merging an increment to `main` · any migration against populated staging data · flipping a feature flag on · consent/waiver template content · Stripe live mode · phase gates G1–G5.

## Test / lint / build commands (once the scaffold exists — task F-01 creates them)
`npm run dev` · `npm run build` · `npm run test` · `npm run test:rls` · `npm run test:e2e` · `npm run lint && npm run typecheck` · `npm run seed` · `npx supabase db reset` (LOCAL ONLY) · `npx supabase migration new <name>`

## Your first action
Execute task **F-01** in `docs/build/TASK_GRAPH.md` (scaffold Vite+React+TypeScript+Tailwind, repo layout per BUILD_MANIFEST §4, CI, and the vitest + Playwright + RLS test harness). Write the plan note first, then implement, then verify, then checkpoint.
