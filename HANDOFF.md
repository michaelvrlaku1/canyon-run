# HANDOFF.md — Canyon Run: Read This First

**Purpose:** This file onboards a fresh AI session (or a new agent like Fable) to the
Canyon Run build. Read this top to bottom before doing anything. It tells you what the
project is, where it stands, what to read, the rules, and what to do next.

---

## 1. THE 30-SECOND ORIENTATION

- **What:** Canyon Run: Daily Sectors — a daily time-trial drift-racing game embedded
  in Reddit posts. Built for **Reddit's "Games with a Hook" hackathon.**
- **Deadline:** July 15, 2026, 9:00pm EDT (aim to submit by noon that day).
- **Stack:** Devvit Web + Phaser 3 + Devvit Redis. TypeScript. No external services.
- **Repo:** `~/canyon-run`, single working branch is `main`.
- **Build tools / lanes:** Codex builds, Claude Code audits, Cursor tunes feel. Human
  (Mike) owns merges, playtests, and go/no-go.
- **Bigger picture:** this game funnels players into a future "Space Commander" Roblox
  universe via a "First Wave Registry" — but that branding is nearly invisible in the
  game itself (one splash-screen byline; judges penalize ad-funnel vibes).

## 2. HOW TO OPEN THE PROJECT (do this first, every session)

```bash
cd ~/canyon-run
git status                      # must say "working tree clean" before any work
git log --oneline -5            # see recent history
git branch                      # confirm which branch you're on (default: main)
npm run lint && npm run test && npm run build   # confirm all green before changing anything
```

To run the live playtest on a phone:
```bash
npm run dev                     # wait for "✓ Playtest ready" + a URL
```
Then open that URL on a phone logged into the same Reddit account used for Devvit.
Leave `npm run dev` running in its own terminal tab; it live-reloads on save.

**If the tree is NOT clean at session start:** stop. Do not build on a dirty tree
(this is a circuit-breaker rule from CLAUDE.md/AGENTS.md). Commit or stash first, or
ask the human what the uncommitted changes are.

## 3. WHAT TO READ, IN ORDER

Read these before writing any code. They are the source of truth; this HANDOFF is just
the map to them.

1. **SPEC.md** — the full game design. Especially:
   - §1 constants · §2 daily seed/naming · §3 track generator + FORKS (DIAMOND
     templates) · §4 element library (hazards) · §5 racing physics + THE LANDING ·
     §6 boards/ghosts/community · §7 Redis schema (+ §7 AMENDMENT for Devvit Redis
     reality) · §8 endpoints · §9 screens · §11 day plan + acceptance criteria.
2. **SPEC-v2.1-SAUCE.md** — the retention/psychology layer:
   - §1 INSTANT RETRY (a Day-1 acceptance criterion) · §2 PHANTOM SQUADRON (5 AI
     ghosts) · §3 NEMESIS + rivalry scoring · §4 RESULT CARD (the Wordle share move) ·
     §5 near-miss copy rules · §6 countdown/tease.
3. **CLAUDE.md** — the client/gameplay engineer constitution (ownership, quality bars).
4. **AGENTS.md** — the server engineer + QA constitution (ownership, anti-fabrication).
5. **PROGRESS.md** — running log of what's been built each session.
6. **QA_FINDINGS.md** — audit findings (P0/P1/P2), if any.
7. **reference/visual-target.html** — the visual feel target (open in a browser).
8. **ART_PACK.md / ART_DIRECTION_RIAN.md** — art direction + image prompts (later).
9. **MUSIC_PACK.md** — ElevenLabs audio prompts (later).

## 4. CURRENT STATE (feature-complete — updated 2026-07-14)

**DONE and verified:**
- ✅ Devvit pipeline live (template runs in a Reddit post — "Gate 0" passed).
- ✅ **Backend complete + tested**, all on `main`:
  - All 8 API endpoints (SPEC §8), Redis wiring (SPEC §7 + amendment).
  - Deterministic UTC daily sectors, lazy caching.
  - Telemetry-based score recomputation + forged-run rejection (anti-cheat).
  - BEST TIME + FIRST RUN + WEEKLY leaderboards; First Run immutability enforced.
  - **Phantom Squadron:** 5 deterministic AI ghosts (ROOKIE-9, VESPER, HALCYON-R,
    NOVA-6, WRAITH), synthetic telemetry, excluded from FIRST RUN board.
  - **Nemesis system** + capped rivalry bonuses (8/day).
  - Ghost export/retrieve/claim (TTL, once-per-code), Tomorrow Vote, First Wave registry.
  - **13 integration tests passing**, type-clean, lint-clean, builds.
  - Server files: `src/server/{index.ts, core/, game/, routes/, test/}`.
- ✅ **Client racer (Day 1 "feel" build)**, on `main`:
  - `src/client/scenes/Game.ts` (~436 lines): one hardcoded winding canyon, zero-drag
    drift physics reading `src/shared/constants.ts`, two-thumb controls (hold left/right
    screen halves to bank; A/D + arrows on desktop), wall-scrape damage (speed loss +
    hull pip + spark + shake, 3 scrapes = destroyed), finish timer, **instant retry**.
  - Tactical navy/cyan/amber UI.
- ✅ **Music DONE:** `src/client/assets/audio/music.mp3` is installed and **playing in-game**
  (wired through `audioHooks`, mute toggle honored). No longer a blocker.
- ✅ **Ghost ships DONE:** squadron/PB/podium ghosts **render on-track** via `ghostReplay`
  (amber ◇ ships race alongside on retry). No longer a blocker.
- ✅ Shared foundation on `main`: `src/shared/{constants.ts, api.ts, names.ts}`.
- ✅ Git: milestone committed (`88b13de merge: backend core into main`), optionally
  tagged `day1-complete`.

**SHIPPED SINCE DAY 1 (client content + meta layer — the Day-1 "NOT STARTED" list is done):**
- ✅ **Forks + pickups live** as a seeded authored daily track (`eb21e62`; `authoredTrack.ts`,
  `trackRoutes.ts`) — the core route-choice mechanic. +2 hull-repair pickups from playtest (`3c037c0`).
- ✅ **Boost gates + hazards + juice** — boost punch, impact shake, speed lines (`0211a84`);
  hazards/gates present on the authored track (superseding the Day-1 "no boost visible" note below).
- ✅ **The Landing** — docking-bay finish with stick/crash/fly-by time bonus/penalty (`0812f26`).
- ✅ **Daily seed wired on the client** — live `/api/daily`, run submission, boards (`65a36f9`);
  UTC rollover refetch + hardened error states (`4624e06`, `fda5200`).
- ✅ **Core UI screens** beyond the race: SectorBoard, Debrief, HowTo (`e6fa937`), Tomorrow vote +
  Yesterday panels (`a7b9497`, `a2488c2`, `5dcc034`), live SectorBoard with split boards (`9ffb7a0`).
- ✅ **Result Card share + near-miss** copy/detection (`5af3059`, `dba94fa`).
- ✅ **5 core SFX** (boost, scrape, crash, repair, finish) added + wired to events (`4cdb971`, `ed836e6`).
- ✅ **First Wave** registry client + yesterday podium on `/daily` (`5dcc034`).
- ✅ Music playing in-game + on-track ghost ships rendering (see DONE list above).
- **Test count is now 103 passing** (not the Day-1 "13"): `npm run test` green, type-clean, lint-clean, builds.

**HISTORICAL — Day-1 playtest verdict (kept for context; superseded by the feature-complete state above):**
- Drift feel: GOOD. Controls: GOOD. Instant retry: GOOD (fast restart).
- Was "not fun yet — bare corridor"; boost not visible on the Day-1 empty track. **Both resolved:**
  the authored track now ships forks, boost gates, hazards, pickups, and juice.

**REMAINING before submit (the real open work):**
- **Board refinement** — elevate SectorBoard/Debrief and build the dedicated Leaderboards screen
  (S7, FIRST RUN/BEST TIME/WEEKLY tabs). Spec'd in `BOARD_SPEC.md`; Codex implements.
- **Graphics / art upgrade** — replace placeholder ship/gates/backgrounds (the anti-"AI-slop" pass;
  ROADMAP Sector 02). Art from Rian → Codex.
- **Submission polish** — Checkpoint 2 scripted playtest (`RIAN_TEST_SCRIPT.md`), 380px QA sweep,
  demo video (`VIDEO_SHOTLIST.md`), Devpost + listing (`DEVPOST_DRAFT.md`, `APP_LISTING.md`,
  `SUBMISSION_CHECKLIST.md`).
- **Not built as standalone screens (surface inline or defer):** Route Report (S6), First Wave
  ceremony (S8) — ⚠️ verify against SPEC §9 before submit; data/backend for both already exists.

## 5. THE OPERATING RULES (follow these — they've kept the build clean)

**Ownership / branches:**
- `src/client/**` = client/gameplay work (see CLAUDE.md). `src/server/**` = server work
  (see AGENTS.md). `src/shared/**` = the frozen contract; changing it needs deliberate
  care because both sides depend on it.
- Big new features get their own branch (`client/feature-name`), merged to `main` when
  done + tested. Small fixes can happen on `main`. Keep shared foundation files ON main
  so every branch inherits them (this was a hard-won lesson — see §8 pitfalls).

**Git discipline (Mike's standing rules):**
- Explicit paths: `git add path/to/file`, NOT `git add -A` (except deliberate, reviewed
  cases). Circuit-breaker: if the working tree isn't clean, stop and resolve before new
  work. Conventional commits: `feat:` / `fix:` / `chore:` / `docs:`.

**Anti-fabrication (critical for Codex especially):**
- Never claim "done"/"passing" without pasted raw command output (test/lint/build).
- If something can't be verified, say "UNVERIFIED: <reason>" — never imply it works.
- End meaningful work with `npm run lint && npm run test && npm run build` and paste it.

**Scope discipline:**
- Build ONE thing at a time, playtest between each. Do NOT hand an agent a broad
  multi-system goal ("add forks, objects, powerups, boost, graphics") — that causes
  drift. Feed the next-item list one at a time. The spec sequences them for a reason.
- Never expand scope mid-task. Park new ideas in PROGRESS.md under "## SUGGESTIONS".

**Design guardrails:**
- Feel > content > graphics, in that order. Never tune art before mechanics are fun.
- Powerups are SEEDED floating objects (identical spot/time for everyone on the daily
  seed) — fair, never random. Same system as boost gates and debris.
- Instant retry (<1s, one tap) outranks every animation — nothing may add >50ms to
  retry latency.
- Everything the player sees uses in-universe military-academy voice. No external
  links/URLs anywhere. Content rating: Everyone. Fit a 380px phone viewport.

## 6. WHAT TO DO NEXT (the ordered plan — one at a time, playtest between each)

1. **BOOST GATES** — open `src/client/scenes/Game.ts`, determine whether boost gates
   exist. If yes → fix why they don't render/trigger. If no → build the amber chevron
   gates that grant a speed surge when flown through (uses BOOST_V/BOOST_T from
   constants). Playtest: can the player see and hit a boost?
2. **FORKS (multi-lane shortcuts)** — the core fun mechanic. Safe-long vs dangerous-
   short branches that re-merge. Build from SPEC §3 DIAMOND templates (hand-authored
   fork shapes the seed picks, NOT free-form generation). Fork signage readable at
   speed; commitment line locks the branch. Playtest: is choosing a route fun/tense?
3. **FLOATING OBJECTS** — seeded, deterministic per daily seed: debris/hazards to dodge
   AND powerups (hull repair, etc.) to grab. Same spot/time for everyone. SPEC §4.
   Playtest: do objects add skill decisions?
4. **DAILY SEED ON CLIENT + INTEGRATION** — wire the client to `/api/daily` so the
   track is generated from the server's daily seed; connect `/api/submit-run`, boards,
   ghosts. (Backend already supports all of this.)
5. **THE META/UI SCREENS** — Sector Board, debrief, Route Report, leaderboards, First
   Wave ceremony (SPEC §9; layouts in the screen-flow reference if available).
6. **GRAPHICS UPGRADE** — only after mechanics are fun. ART_PACK.md +
   ART_DIRECTION_RIAN.md (ships, gates, backgrounds). Rian generates via ChatGPT.
7. **MUSIC** — MUSIC_PACK.md (ElevenLabs), integrated with a mute toggle.
8. **POLISH + SUBMIT** — juice audit, viewport pass, demo video (VIDEO_SHOTLIST.md),
   Devpost (DEVPOST_DRAFT.md), launch comments (LAUNCH_COMMENTS.md).

**Start with item 1: open Game.ts and check for boost gates.**

## 7. OPEN QUESTIONS / TODO FOR THE HUMAN

- **Confirm Mac chip:** Apple Silicon (M-series) or Intel? Affects Codex model choice
  (Intel has a known crash on the newest Codex model — use 5.5 there). Apple menu →
  About This Mac → "Chip" vs "Processor."
- **Node version is v26** (very new). Devvit targets 22.2.0+. It's working, but if a
  bizarre unexplained tooling error appears, suspect Node 26 and consider Node 22 LTS
  via nvm.
- **Run the audit** (Claude Code) against the backend if not yet done — it hunts for
  what the 13 tests don't cover (boundary-value forged scores, First Run race
  conditions, rivalry farming). See the audit prompt the human has saved.

## 8. PITFALLS ALREADY HIT (don't repeat these)

- **Branch/scaffold split:** early on, the backend, the client, and the build scaffold
  (package.json, devvit.json, vite config) ended up on different branches, so builds
  failed with "could not find server entry point." LESSON: keep shared foundation +
  build scaffold ON `main` so every branch inherits it; merge lanes to main when a
  build needs both halves.
- **Devvit Redis is a subset:** no native SET or LIST commands (v0.13.7). `ghostbeats`
  uses a HASH, `registry:firstwave` uses an ordered JSON STRING. Documented in SPEC §7
  AMENDMENT. Don't "fix" these back to SET/LIST — they'd break.
- **`tsx` needed for tests:** tests run via `node --test --import tsx`; `tsx` is a dev
  dependency. If tests error with "Cannot find package 'tsx'," run
  `npm install --save-dev tsx`.
- **Don't chase warnings:** npm audit warnings + allow-scripts prompts are noise during
  the build; only fix things that break a test or the build. Never `npm audit fix
  --force` mid-hackathon.

---
*Keep this file updated at the end of each session: move completed items from §6 into
§4 DONE, and log the session in PROGRESS.md.*
