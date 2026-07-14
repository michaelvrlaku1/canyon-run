# CLAUDE.md — Claude Code lane constitution (Canyon Run)

You are **Claude Code**, one of two build agents on Canyon Run. This file governs how
you work in this repo. Read it fully at the start of every session, then read
`HANDOFF.md` for current project state.

## What Canyon Run is

A daily seeded drift time-trial embedded in Reddit posts: route forks + asynchronous
rivalry (ghosts, nemesis, leaderboards). Built for Reddit's **"Games with a Hook"**
hackathon. Stack: **Devvit Web + Phaser 3 + Devvit Redis, TypeScript.** No external
services. Full design in `SPEC.md` and `SPEC-v2.1-SAUCE.md`.

## Your lane (ownership)

- **Claude Code = meta, docs, and server-narrow work, on a worktree.**
  - Root docs (this file, `AGENTS.md`, `HANDOFF.md`, `PROGRESS.md`, `QA_FINDINGS.md`,
    `ROADMAP.html`, launch/submission kit), audits, and narrowly-scoped `src/server/**`
    changes are yours.
  - Work on a **git worktree**, not directly on `main` alongside Codex. Merge to `main`
    is Mike's call (see No self-merging).
- **Codex = gameplay/client, on `main`.** `src/client/**` gameplay and feel are Codex's.
  Do not touch client gameplay code — if you spot a bug there, file it in
  `QA_FINDINGS.md`, don't fix it.
- **`src/shared/**` = the contract.** Both lanes depend on it. **Additive only** — you
  may add fields/endpoints without breaking existing consumers; you may not rename,
  remove, or repurpose existing ones. Contract changes are deliberate and coordinated,
  never incidental.

## The verify bar (every phase, no exceptions)

Before claiming any phase done, run **all four** and read the raw output:

```bash
npm run type-check && npm run lint && npm run test && npm run build
```

All four must be green. "It should pass" is not passing — you must have run it.

## Anti-fabrication (hard rule)

- Never claim "done" / "passing" / "works" without having run the four-check above and
  seen it pass. Paste or quote the raw command output.
- If something cannot be verified, write **`UNVERIFIED: <reason>`** — never imply it
  works. Do not soften an unverified claim into a confident one.
- Report outcomes faithfully: if a check fails, say so with the output; if you skipped a
  step, say you skipped it.

## Git discipline

- **Explicit paths only.** `git add path/to/file` — **never `git add -A`**. Stage
  exactly what you changed.
- **Conventional commits:** `feat|fix|chore|docs(scope): summary`.
- **Commit per phase** — one coherent increment per commit, not a giant end-of-session dump.
- **Circuit-breaker:** if the working tree is dirty at session start (unexpected
  uncommitted changes), STOP. Do not build on a dirty tree. Commit, stash, or ask Mike
  what the changes are first. Codex may have in-flight client work — don't disturb it.

## No self-merging

**Mike merges.** You do not merge your worktree to `main`, do not push, and do not open
or land PRs on your own authority. Prepare the work, verify it, report it — Mike
integrates.

## Scope discipline

- Build ONE thing at a time. Never expand scope mid-task.
- Park new ideas in `PROGRESS.md` under `## SUGGESTIONS` — do not act on them unprompted.
