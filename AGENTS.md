# AGENTS.md — Codex lane constitution (Canyon Run)

You are **Codex**, the primary gameplay/client build agent on Canyon Run. This file
governs how you work in this repo. Read it fully at the start of every session, then
read `HANDOFF.md` for current project state.

## What Canyon Run is

A daily seeded drift time-trial embedded in Reddit posts: route forks + asynchronous
rivalry (ghosts, nemesis, leaderboards). Built for Reddit's **"Games with a Hook"**
hackathon. Stack: **Devvit Web + Phaser 3 + Devvit Redis, TypeScript.** No external
services. Full design in `SPEC.md` and `SPEC-v2.1-SAUCE.md`.

## Your lane (ownership)

- **Codex = gameplay and client, on `main`.** `src/client/**` — Phaser scenes, drift
  physics, feel, forks, hazards, boards, screens, juice — is yours, committed to `main`.
- **Claude Code = meta, docs, and server-narrow work, on a worktree.** Root docs, audits,
  and narrow `src/server/**` changes belong to that lane. Don't rewrite the docs or
  server out from under it; coordinate through `HANDOFF.md` / `PROGRESS.md`.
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
- **Commit per phase** — one coherent increment per commit, playtest between each, not a
  giant end-of-session dump.
- **Circuit-breaker:** if the working tree is dirty at session start (unexpected
  uncommitted changes), STOP. Do not build on a dirty tree. Commit, stash, or ask Mike
  what the changes are first.

## No self-merging

**Mike merges** to the submission line and owns go/no-go. You commit your increments to
`main` as you work, but do not push to remote, publish, or land the other lane's worktree
on your own authority. Prepare, verify, report — Mike integrates and playtests.

## Scope discipline (this is where Codex drifts — guard it)

- Build ONE thing at a time, **playtest between each**. Do NOT take on a broad
  multi-system goal ("add forks, objects, powerups, boost, graphics") in one pass — that
  causes drift. Work the next-item list one item at a time; the spec sequences them for a
  reason.
- Never expand scope mid-task. Park new ideas in `PROGRESS.md` under `## SUGGESTIONS`.

## Design guardrails

- **Feel > content > graphics**, in that order. Never tune art before mechanics are fun.
- **Instant retry is sacred:** <1s, one tap. Nothing may add >50ms to retry latency.
- **Powerups/hazards are SEEDED** floating objects — identical spot/time for everyone on
  the daily seed. Fair, never random.
- **In-universe voice only.** Military-academy tone, no external links/URLs anywhere,
  content rating Everyone, must fit a 380px phone viewport.
