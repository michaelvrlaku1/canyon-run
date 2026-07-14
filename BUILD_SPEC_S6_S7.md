# BUILD SPEC — S6 Route Report + S7 Full Board

**Branch:** `client/board-refinement` · **Baseline:** 123 tests green, `c8dc74d`
**Lane:** Codex builds · Claude Code audits (see §7)
**Deadline:** Wed Jul 15, NOON EDT internal / 9:00 PM EDT hard
**Status of this doc:** authoritative build target. If this doc and a chat message
disagree, this doc wins. If this doc and `SPEC.md` disagree, ask Mike.

---

## 1. GOAL — one sentence

**Every button on Debrief and SectorBoard leads somewhere real**, built from
existing components and already-fetched data — no new scenes, no new endpoints,
no physics changes.

**Why this matters:** a button that does nothing is the loudest "AI slop" signal
on the board. Judges click everything. Four buttons currently point at
destinations that were never built.

---

## 2. ARCHITECTURE DECISION — NON-NEGOTIABLE

### Build overlays inside existing scenes. Do NOT register new Phaser scenes.

**Rationale:** scene registration (`game.ts:7`) + transitions + back-navigation +
state preservation is where bugs hide, and there is no time to test that surface
before submit. An overlay reuses the already-tested SectorBoard/Debrief
lifecycle. **Same user-visible outcome, a fraction of the risk.**

- Overlays are `Container`s rendered above the host screen at a defined depth.
- They mount/unmount within the host scene. No `scene.start()`, no `scene.launch()`.
- Host screen state is untouched underneath — closing an overlay restores the
  exact prior view with zero refetch.

**If you believe a scene is genuinely required, STOP and ask Mike. Do not build
one unprompted.**

---

## 3. WHAT TO BUILD

### 3.1 — S7 FULL BOARD (overlay)

**Triggers (both open the SAME overlay — one component, one code path):**
- `FULL BOARD ▸` — SectorBoard
- `LEADERBOARDS` — SectorBoard

**Structure — two tabs. This is the point of the screen:**

| Tab | Content | Why it exists |
|---|---|---|
| **FIRST RUN** | One immutable run per pilot. Locked. | **This is the hook.** One shot, no retries, permanent. |
| **BEST TIME** | Best of all runs today. | The grind loop. Why you keep retrying. |

Default tab: **FIRST RUN** (the hook leads).

**Rows:** `RANK · PILOT · ROUTE CHIP · TIME`
- Route chip: `L-L` / `L-R` / `R-L` / `R-R`, styled per `theme.ts`
- YOU row: amber gradient + accent bar (pattern already exists in SectorBoard)
- Scroll if rows exceed viewport. No pagination.

**Data:** already present in the `/daily` payload. **No new fetch. No new endpoint.**
If a required field is genuinely absent, STOP and report — do not add an endpoint.

**Reuse (do not rewrite):** `LeaderboardGrid.ts`, `panel.ts`, `theme.ts` type ramp.

**Close:** `✕` button **AND** `Escape` key **AND** tap-outside. All three call one
handler.

**Empty state:** `NO RUNS LOGGED — FLY THE SECTOR TO CLAIM RANK 1`
Never render a blank panel.

---

### 3.2 — S6 ROUTE REPORT (overlay)

**Triggers (both open the SAME overlay):**
- `ROUTE REPORT` — SectorBoard
- `ROUTE REPORT ▸` — Debrief

**Content — the four route combinations:**

```
ROUTE     FIELD     FASTEST     YOU
L-L       12%       14.36s      14.36s  ◆ YOUR LINE
L-R       8%        16.02s      —
R-L       12%       15.44s      15.32s
R-R       68%       14.68s      —
```

- **FIELD** = % of logged runs that chose that route (derive from the `route`
  field on board entries — already fetched)
- **FASTEST** = best time recorded on that route today
- **YOU** = your best on that route, `—` if never flown
- Highlight YOUR LINE with the amber accent

**Headline line (top of overlay):**
`FIELD FAVORS R-R · 68% — FASTEST LINE TODAY: L-L · 14.36s`

**Why this screen earns its place:** it is the only artifact that *proves the fork
mechanic is meaningful rather than decorative*. It is direct evidence for **Best
Use of Phaser ($5K)** (seeded deterministic tracks with real strategic forks) and
**User Contributions ($3K)** (the field's collective choices are content). It is
also the most screenshot-able thing in the game for Devpost.

**Data:** derived entirely from board entries already in memory. **No new endpoint.**

**Empty state:** `INSUFFICIENT TELEMETRY — NO ROUTES LOGGED THIS SECTOR`

---

### 3.3 — EXPORT GHOST — **VERIFY BEFORE BUILDING**

The ghost export/claim endpoints are listed as complete, and the `LOAD ▸` side
exists on SectorBoard. Export may already work and simply be unclickable due to
the hit-target defect.

**Do this first:**
1. Report whether `EXPORT GHOST` has a working callback and produces a code.
2. **If it works:** it needs only the hit-target fix + copy-to-clipboard +
   a confirmation (`GHOST CODE COPIED`). Do not rebuild it.
3. **If it does not:** report before building anything.

---

## 4. HARD CONSTRAINTS

- ❌ **No new Phaser scenes.** No `scene.start()` / `scene.launch()` for these.
- ❌ **No new server endpoints.** Use already-fetched data.
- ❌ **No external services.** Devvit sandbox forbids them.
- ❌ **Physics, collision bodies, telemetry, and the submit path: DO NOT TOUCH.**
- ⚡ **Instant retry stays <1s.** Overlays use existing textures only. Nothing
  loads mid-race. Nothing added to the race loop.
- 📱 **380px viewport.** No overflow, no clipped text. Word-wrap everything.
- 🎯 **All hit targets ≥44×44px**, on the **panel**, not the text glyph.
- 🚫 **No strobe, blink, or looping animation.** Calm motion only.
- 🎖️ In-universe military-academy voice. Active voice. Sentence case in body copy.

---

## 5. COPY RULES

- A label names what the pilot controls, never how the system is built.
- An action keeps its name through the flow: `EXPORT GHOST` → toast reads
  `GHOST CODE COPIED`.
- Empty states give direction, not mood. `NO RUNS LOGGED — FLY THE SECTOR TO
  CLAIM RANK 1`, never `Nothing here yet :(`.
- Errors state what happened and what to do. Never vague, never apologetic.

**Relabel (copy only, zero logic):**
- `TOMORROW VOTE` → `VOTE ON TOMORROW ▸` (it navigates to the board — the label
  should say so)
- `EXPORT GHOST` → add subtitle: `Share your run as a code others can race`

---

## 6. BUILD ORDER + DEFINITION OF DONE

Build in this order. **Four checks + commit after each phase.**

| # | Phase | Done when |
|---|---|---|
| 1 | Systemic hit-target fix (shared helper, panel-interactive, ≥44px) | Every button on Debrief + SectorBoard responds anywhere on its visible panel |
| 2 | RETRY: click + Enter + R, all → same handler at `Game.ts:1231` | All three fire; retry still <1s |
| 3 | Export Ghost verification report | Table delivered to Mike; no code written yet |
| 4 | S7 Full Board overlay | Both triggers open it; both tabs render; empty state; 3 close paths |
| 5 | S6 Route Report overlay | Both triggers open it; 4 routes + field %; empty state; 3 close paths |
| 6 | Copy pass (§5) | No overflow at 380px |

**Definition of done — all must be true:**
- [ ] **Zero dead buttons** on Debrief and SectorBoard
- [ ] Every overlay has an empty state
- [ ] Every overlay closes via ✕, Escape, and tap-outside
- [ ] `git diff main...client/board-refinement -- src/server` shows **only** the
      daily-submit-limit removal — no other server changes
- [ ] No new scenes in `game.ts`
- [ ] Test count **>123**, all green
- [ ] Four checks green with **raw output pasted**
- [ ] Screenshots of each overlay at 380px

---

## 7. AUDIT PROTOCOL — CLAUDE CODE LANE

Claude Code audits **the code, not Codex's report.** Trust-level classification:
every finding is `VERIFIED` (read the code / ran it) or `UNVERIFIED: <reason>`.

**Deliver this table:**

| BUTTON | CALLBACK? | DESTINATION EXISTS? | HIT ≥44px? | EMPTY STATE? | VERDICT |
|---|---|---|---|---|---|
| FULL BOARD ▸ | | | | | |
| LEADERBOARDS | | | | | |
| ROUTE REPORT (SectorBoard) | | | | | |
| ROUTE REPORT ▸ (Debrief) | | | | | |
| EXPORT GHOST | | | | | |
| RETRY | | | | | |
| TOMORROW VOTE | | | | | |
| IGNITION | | | | | |

**Then verify the guardrails independently:**
1. `git diff main...client/board-refinement -- src/server` — **only** the rate-limit
   removal? Any other server diff is a red flag.
2. `grep -rn "scene.start\|scene.launch\|scene.add" src/client/game.ts` — no new
   scenes registered?
3. `git diff` on physics/collision/telemetry files — **must be empty**.
4. Does anything new load during the race loop? (retry <1s guard)
5. `npm run type-check && npm run lint && npm run test && npm run build` — run it
   yourself. Do not trust a pasted summary.

**Never fabricate proof.** If it cannot be verified, say `UNVERIFIED` and why.
Codex correctly refused to fake a leaderboard screenshot in a prior session —
hold that standard.

---

## 8. GIT

- Conventional commits, one per phase.
- Explicit paths only. **Never `git add -A`.**
- Circuit-breaker on a dirty tree.
- **No self-merging — Mike merges.**

---

## 9. THE STANDING LESSON

> 122 green tests, four checks green all night — and the game silently rejected
> every real run. **Every genuine bug this build has been found by Mike playing
> the game.** Agent reports are not verification. Playtest gates are.

Stop for Mike's eyes after each visual change.
