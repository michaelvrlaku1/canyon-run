# PROGRESS LOG — Canyon Run

## 2026-07-13 — server/backend-core

- Milestone 1: implemented all eight SPEC §8 HTTP endpoint paths with Devvit context authentication and Devvit Redis wiring. Added HTTP integration coverage for every endpoint.
- Milestone 2: implemented UTC daily seed/cache, server telemetry validation and score recomputation, rate limiting, BEST TIME / FIRST RUN / WEEKLY boards, and atomic First Run field creation with `HSETNX`.
- Milestone 3: implemented five deterministic Phantom Squadron entries and compressed ghosts, leaderboard interleaving, nemesis assignment, phantom bonuses, WRAITH bonus, and the 8/day Rivalry Bonus cap.
- Milestone 4: implemented PB ghost export/retrieval/claim, 30-day TTL, once-per-code enforcement, completed-run Tomorrow Vote and next-day injection, Mirror Monday generation, and First Wave Registry writes.

Verification evidence:

```text
$ npx eslint 'src/server/**/*.{ts,tsx}'
(exit 0; no output)

$ TS_NODE_TRANSPILE_ONLY=true TS_NODE_PROJECT=tools/tsconfig.server.json node --loader ts-node/esm --experimental-specifier-resolution=node --test src/server/test/api.integration.test.ts
tests 13
suites 1
pass 13
fail 0
cancelled 0
skipped 0
todo 0
```

Open blockers / unverified:

- SPEC §7 requires `user:{userId}:ghostbeats` to be a Redis SET and `registry:firstwave` to be a Redis LIST. Installed Devvit Web Redis 0.13.7 exposes neither SET nor LIST commands. The exact key names and behavior are implemented with a HASH and JSON STRING respectively, but the Redis data types do not match the locked spec.
- `npm run type-check` reaches a pre-existing error at `src/shared/names.ts:44` (`string | undefined` returned as `string`). Server files are clean in the same run; shared files are outside this task's write boundary.
- `package.json` has no `test` script. This task forbids edits outside `src/server/**` except this log, so the integration command cannot be installed as `npm run test` without owner authorization.
