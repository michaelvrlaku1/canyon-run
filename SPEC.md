# SPEC.md — v2 — CANYON RUN: DAILY SECTORS
**Status: LOCKED. Supersedes SPEC v1 (Cadet Trials three-trial plan) in full.**
**Deadline: July 15, 2026 9:00pm EDT — publish for review July 14, submit by noon July 15.**
**Stack: Devvit Web + Phaser 3 (Arcade-style custom physics) + Devvit Redis. No external services.**

---

## 0. One-Paragraph Summary

Canyon Run is a daily time-trial drift racer inside a Reddit post. Every player worldwide flies the **same seeded sector each day** — a winding canyon with **forked routes** (choose your path, routes re-merge), daily hazard elements, boost gates, and an optional high-risk **Landing** finish. Two leaderboards per day: **Best Time** (unlimited retries) and **First Run** (your first attempt, locked forever). Runs export **ghost codes** for comment-section races, route strings (`L-R`) fuel strategy debate via the **Route Report**, and players **vote on tomorrow's hazard**. Ranks accrue toward **First Wave** status (2,500 CAI + 3-day streak) and the in-universe Fleet Registry.

---

## 1. Global Constants — `src/shared/constants.ts` (single source of truth)

```ts
export const GAME = {
  VIEWPORT: { WIDTH: 380, HEIGHT: 600 },
  DAY_BOUNDARY: "00:00 UTC",
  RUN_MAX_SCORE: 1000,
  FIRST_WAVE: { CAI_THRESHOLD: 2500, STREAK_REQUIRED: 3 },
  RETRIES: "unlimited",            // Best Time board; first attempt also writes First Run board
  GHOST_TTL_DAYS: 30,
};

export const PHYSICS = {           // Day 1 tunes these ON A REAL PHONE; then they freeze
  ROT: 3.1,        // rad/s bank rate
  ACC: 175,        // forward accel px/s^2 (engine always on)
  MAXS: 255,       // base speed cap px/s
  BOOST_V: 150,    // additive cap during boost
  BOOST_T: 2.0,    // boost duration s
  GRIP: 3.2,       // velocity-to-facing alignment rate (drift feel)
  SCRAPE_IFRAMES: 0.8,
  HULL: 3,
};

export const RANKS = [
  { name: "Recruit",         minCAI: 0 },
  { name: "Cadet",           minCAI: 400 },
  { name: "Ensign",          minCAI: 1000 },
  { name: "Lieutenant",      minCAI: 2500 },   // First Wave eligible w/ streak
  { name: "Commander",       minCAI: 4800 },
  { name: "Fleet Commander", minCAI: 8500 },
];
```

---

## 2. Daily Seed, Sector Naming, Determinism

- `seed = xmur3("SC-RUN-" + "YYYY-MM-DD")` → mulberry32 PRNG in `src/shared/rng.ts`.
- Server endpoint `/api/daily` is the ONLY source of the date (prevents timezone/clock cheating). It lazily generates and caches the day's `SectorDef`.
- **Everything about the day derives from the seed via pure functions:** track graph, element assignment, sector + route names, hidden line placement, Landing bay dimensions, par times.
- **Sector naming:** `"SECTOR " + (seeded 1-2 char code) + ": " + pick(NAME_BANK)`. NAME_BANK ≥ 60 entries, military-ominous tone ("THE WIDOWMAKER", "BROKEN TOOTH PASS", "STATIC HOLLOW", "VULTURE'S THROAT"...). Route names from a second bank ("SIDEWINDER", "THE CHUTE", "LONG DARK", "NEEDLE"...). Names must never repeat within 30 days (seeded index rotation).

---

## 3. Track Generator — Segment-Stitch Architecture (risk-managed)

The track is a **sequence of stitched segment templates**, not free-form generation.

### 3.1 Segment types
```
STRAIGHT(len)        gentle variance corridor
WEAVE(len, amp)      S-curves, seeded amplitude/frequency
SQUEEZE(len)         width pinch to 60% for a short stretch
DIAMOND(fork)        fork → two parallel channels → merge  (THE core innovation)
FINALE(landing)      finish line + optional Landing bay beyond it
```

### 3.2 Daily track recipe (seeded)
```
START → 2-3 body segments → DIAMOND#1 → 1-2 body segments → DIAMOND#2
      → 1-2 body segments → [DIAMOND#3 only on special days] → FINALE
Total length: 5,800–7,200 world px. Width: 118±34 narrowing ~20% by the end.
```

### 3.3 DIAMOND (fork) rules — hard constraints
- Gentle Y-split: both channels visible on a 380px screen for the first ~120px after the fork, then diverge; unchosen branch scrolls off-camera. **Camera never rotates or zooms.**
- **Commitment line** across the fork mouth: crossing it locks `branch = L | R`. Collision, elements, and rendering then apply ONLY to the locked branch until the merge line.
- Branch tradeoff is seeded from template pairs, e.g.:
  - `SAFE_LONG` (wider, +18% path length, no hazards) vs `DANGER_SHORT` (narrow, hazard-dense, −18%)
  - `BOOST_RICH` (3 boost gates, tight) vs `PLAIN_WIDE` (0 gates, forgiving)
  - `HIDDEN_LINE` variant (see 3.5)
- **Fork signage** rendered at every fork mouth, readable at top speed: length bar glyph (▬▬▬ vs ▬) + danger pips (⚠ count). No other info. No signage lies — hidden lines are *bonuses inside* a branch, never trap branches.
- Checkpoints sit ON merge lines so split deltas are route-comparable.
- Build **6 hand-tuned DIAMOND templates** in Phaser first (Day 2 core task); seed picks + parametrizes them. Free-form fork generation is BANNED for this hackathon.

### 3.4 Route notation
- Route string = fork choices in order: `"L-R"`, `"R-R-M"` (M reserved for future 3-way; do not build 3-way now).
- Stamped on: debrief, both leaderboards (as a column), ghost codes, share text.

### 3.5 Hidden line (1 per day, seeded)
- One branch contains an unsignposted reward: a tight boost cluster or a squeeze-shortcut requiring a perfect line, worth ~1.5–2.5s to executors.
- Placement/type from seed. NEVER mentioned in UI. The community's job is to find it.

---

## 4. Element Library (daily modifiers)

Seed assigns **2–3 elements per day** from the shipped library, each bound to specific segments (never all-track). Ship these six at launch, in build order:

| ID | Element | Effect | Reuse |
|---|---|---|---|
| E1 | GRAVITY WELL | off-track well bends your line near it | Vectoring demo physics |
| E2 | CROSSWIND | lateral shove zone, particle streaks show direction | Vectoring wind |
| E3 | DRIFT ICE | GRIP drops to 1.4 in marked blue sections | constant swap |
| E4 | DEBRIS DRIFT | slow-moving rocks cross the channel on seeded sinusoids | Docking debris |
| E5 | BLACKOUT | visibility cone (headlight) in marked stretches | render mask |
| E6 | SQUEEZE STORM | extra SQUEEZE segments + narrower baseline | generator param |

Special calendar days (seeded from date, no manual ops):
- **ONE-HULL SUNDAY** (every Sunday): HULL=1. Announced on the intro screen with skull iconography.
- **MIRROR MONDAY** (alternating): same track as Sunday, mirrored. Cheap novelty, invites time comparisons.

Element library is designed to grow post-launch; IDs are stable strings in the SectorDef.

---

## 5. Racing Physics & Run Rules

- Engine always on (PHYSICS.ACC toward facing, capped MAXS). Hold left/right screen halves to bank; keyboard A/D + arrows on desktop.
- Grip model: velocity lerps toward facing at GRIP/s → controllable drift. **Day 1's entire job is tuning PHYSICS on a real phone until this is fun on an empty track. Constants freeze after Day 1.**
- Wall scrape: lose ~40% speed, −1 hull, 0.8s i-frames, sparks + shake. Hull 0 = SHIP DESTROYED (DNF; retry allowed).
- Boost gates: amber chevrons on the racing line; +BOOST_V cap for BOOST_T, gold trail.
- 4 checkpoints (on merges + seeded body points) with live split delta vs par pace (green −/red +).
- Par times: computed by server simulating a clean mid-skill line per route (or calibrated formula: pathLength / parSpeed(215) + hazard tax). GOLD = 0.91×par, SILVER = 1.06×par, BRONZE = 1.26×par.

### 5.1 THE LANDING (risk/reward finish)
- Crossing the finish line records `rawTime`.
- Beyond the finish: a docking bay (Docking-demo physics moment). Two outcomes:
  - **STICK IT:** come to <20 px/s inside the bay within 4s of crossing → `finalTime = rawTime − 2.5s`, "PERFECT LANDING" stamp.
  - **CRASH:** hit bay walls > 40 px/s → `finalTime = rawTime + 3.0s`, "HARD CONTACT".
  - **FLY-BY:** ignore the bay entirely → `finalTime = rawTime`. Always safe to skip.
- Landing outcome stored with the run (`landing: "stick"|"crash"|"skip"`) and shown on leaderboards as ◆ / ✕ / –.

### 5.2 Run score (0–1000) → CAI
```
timeScore   = clamp((BRONZE - finalTime) / (BRONZE - GOLD), 0, 1) * 780
boostScore  = gatesHit / gatesOnChosenRoute * 120
hullScore   = hullRemaining / HULL * 100
runScore    = round(timeScore + boostScore + hullScore)      // DNF = 0
dailyCAI    = bestRunScore + firstRunBonus(50 if First Run finished, 0 if DNF)
            + streakMult: +5% per consecutive day, cap +25%
```
Server recomputes everything from raw telemetry; rejects impossible values (finalTime < 60% of GOLD, negative counts, telemetry length mismatch, >40 submits/day).

---

## 6. Boards, Ghosts, Community Systems

### 6.1 Dual daily leaderboards
- **BEST TIME**: top 50 by finalTime asc + own pinned row. Columns: rank · callsign · time · route · landing icon.
- **FIRST RUN**: identical, but only each user's first completed attempt of the day; immutable once written. This board is the culture engine — surface it as the DEFAULT tab.

### 6.2 Ghost stack (one renderer, three sources)
- Ghost = compressed telemetry: sampled `[t, x, d]` at 10Hz, delta-encoded, quantized ints; ≤ 2.5KB. Branch choices implicit in positions.
- **Personal best ghost**: auto-races beside you on every retry (toggle in settings).
- **Podium ghosts**: yesterday's + today's top-3 loadable from the leaderboard row (one tap).
- **Ghost codes**: `SC-RUN:{YYMMDD}-{6char base36}` → Redis `ghost:{code}` `{telemetry, finalTime, route, landing, callsign, date}`, TTL 30d. Import field on intro screen. Beating an imported ghost's finalTime: +50 CAI once per code per user.
- Share text auto-copied on export:
  `SECTOR 7G: WIDOWMAKER — 33.41s · route L-R · FIRST RUN ◆ — beat my ghost: SC-RUN:260712-K3F9QZ`

### 6.3 Route Report (post-run screen — manufacture the debate)
- Today's route distribution bar (e.g. L-L 41% · L-R 27% · R-L 9% · R-R 23%)
- Fastest time per route + which route dominates the top 10
- Your route vs the crowd ("You ran L-R — 27% of cadets agree")

### 6.4 Tomorrow Vote
- After any completed run: one binary vote, seeded pair from the element library — "TOMORROW'S LEFT FORK: ❄ DRIFT ICE vs ⚫ BLACKOUT".
- Winning element is injected into tomorrow's SectorDef generation (one reserved slot). One vote per user per day. Live tally shown after voting.

### 6.5 First Wave & meta
- First Wave unlock: cumulative CAI ≥ 2500 AND streak ≥ 3 (once earned, permanent) → clearance ceremony → Fleet Registry (callsign capture, 3–20 chars alphanum/underscore, "Commission Reserved — Registry #00042"). In-universe copy ONLY; the word "Roblox" appears once as an input hint; **zero links/URLs anywhere**.
- Streak: a day counts if ≥1 completed run (finish line crossed). Reset if a UTC day missed.
- Weekly Championship: sum of best 5 dailyCAI in the ISO week → weekly board + "CHAMPION" flair note. Lets a broken streak still matter.
- Pathfinder badge: medal (bronze+) on EVERY route of one day → badge + 100 CAI (weekly cap 1).

---

## 7. Redis Schema (exact keys)

```
user:{userId}:profile          HASH  { callsign, cumulativeCAI, rank, streak, lastPlayedDate,
                                       firstWave, registeredCallsign, pbGhostRef, createdAt }
user:{userId}:day:{date}       HASH  { bestTime, bestScore, bestRoute, bestLanding,
                                       firstTime, firstScore, firstRoute, firstLanding,
                                       runs, dailyCAI, votedFor }
daily:{date}:sectordef         STRING JSON (full SectorDef; lazily created)
daily:{date}:lb:best           ZSET  member=userId, score=finalTime_ms      (expire 14d)
daily:{date}:lb:first          ZSET  member=userId, score=finalTime_ms      (expire 14d)
daily:{date}:routes            HASH  { "L-L": n, "L-R": n, "R-L": n, "R-R": n }
daily:{date}:routebest         HASH  { "L-R": finalTime_ms, ... }
daily:{date}:vote              HASH  { optionA, optionB, countA, countB }
week:{isoWeek}:lb              ZSET  member=userId, score=sum best5 dailyCAI
ghost:{code}                   STRING JSON { telemetry, finalTime, route, landing, callsign, date } TTL 30d
ghost:pb:{userId}              STRING JSON (personal best telemetry, overwritten on PB)
user:{userId}:ghostbeats       SET   claimed codes
registry:firstwave             LIST  JSON { userId, callsign, cumulativeCAI, ts }
```

## 8. Server Endpoints

```
GET  /api/daily          → { date, sectorDef, userDayState, profile, voteState, podiumGhostRefs }
POST /api/submit-run     → { telemetry, route, landing, raw metrics }
                           → server validates + recomputes → { finalTime, runScore, dailyCAI,
                             isFirstRun, pbImproved, rank, streak, firstWaveUnlocked,
                             routeReport, medal }
GET  /api/ghost/:code    → ghost JSON | 404          POST /api/ghost/export → { code }
POST /api/ghost/claim    → { bonusGranted }          POST /api/vote → { tally }
POST /api/registry       → { registryNumber }
GET  /api/leaderboard?board=best|first|week&route=optional → rows + own row
```
Rate limits: submit-run 40/day, ghost export 10/day, vote 1/day.

## 9. Screens (380px-first, touch ≥44px, bundled Chakra Petch, navy/cyan/amber)

1. **S1 Briefing** (first run only): 3 panels — same run for everyone / First Run is forever / First Wave threshold.
2. **S2 Sector Board** (home): sector name plate, today's elements as icons, streak flame, rank + CAI, [IGNITION], First Run status chip, ghost-code input, leaderboard + Route Report buttons, vote status, First Wave banner.
3. **S3 Race**: HUD (clock, velocity, hull pips, checkpoint counter), canvas, progress rail with fork markers, control hints, split popups, fork signage in-world.
4. **S4 The Landing** (post-finish, seamless): bay appears; STICK/CRASH/FLY-BY resolves in ≤4s.
5. **S5 Debrief**: finalTime w/ landing modifier line-item, medal ceremony, score bars (time/boost/hull), route string stamp, [EXPORT GHOST] [RETRY] [ROUTE REPORT].
6. **S6 Route Report**: distribution bars, per-route bests, your-route context, → Tomorrow Vote inline.
7. **S7 Leaderboards**: tabs FIRST RUN (default) / BEST TIME / WEEKLY; route column + filter; podium ghost load buttons; own row pinned.
8. **S8 First Wave Ceremony → Registry**.

## 10. Juice Checklist (Day 5 audit; all mandatory)
Engine hum pitch-tracks speed · bank tick · scrape sparks + 2px shake + hull flash · boost ignition flash + gold trail + pitch rise · checkpoint split chime (green/red variants) · fork commitment "CLUNK" + branch name flash · hidden-line discovery shimmer cue · finish flare · Landing: dust ring + "PERFECT LANDING" stamp / crash thud · medal spin-slam · rank-up gold particles · First Run heartbeat pulse on the very first attempt of the day · all feedback <100ms · mute toggle (settings only in localStorage; game state NEVER).

## 11. Day Plan & Acceptance Criteria

- **Day 1 — FEEL.** Empty-track racer tuned on a real phone until fun. PHYSICS constants frozen by EOD. Server: /api/daily + /api/submit-run stubs→real, anti-cheat v1. ✅ = 3 non-team humans say "one more try" unprompted.
- **Day 2 — GENERATOR.** 6 DIAMOND templates, segment stitching, 6 elements, sector/route naming, fork signage + commitment. ✅ = same seed → identical track on 2 devices; all 4 routes finishable; forks readable at speed.
- **Day 3 — META.** Dual boards, medals/par, streaks/ranks/CAI, The Landing, PB ghost, debrief + Route Report. ✅ = full loop on phone; First Run immutability verified; forged submit rejected.
- **Day 4 — COMMUNITY.** Ghost codes E2E (export device A → race device B), podium ghosts, Tomorrow Vote wired into next day's generation, First Wave ceremony + Registry, Pathfinder badge. ✅ = comment-pasted code races correctly; vote alters next-day SectorDef in test.
- **Day 5 — POLISH.** Full juice audit, 3-viewport pass, onboarding, copy pass (GPT reviewer), icon/splash, empty/loading states, kill remaining slop. ✅ = checklist 100%.
- **Day 6 — FREEZE.** `devvit publish` for review (morning), demo video (open on a photo-finish ghost race at a fork merge), Devpost draft in judges' vocabulary, seed launch post + own ghost codes in comments. Submit July 15 by noon.

## 12. Compliance & Anti-Slop Guards
No external links/URLs. No AI/Reddit-meta references in copy. In-universe military-academy voice everywhere. Bundled font, custom icon/splash, no placeholder text, no default debug rendering. Single Roblox hint in Registry input only. Content rating: Everyone. Devvit Rules compliant; data collected = one voluntarily entered callsign string.

## §7 AMENDMENT (approved 2026-07-13) — Devvit Redis 0.13.7 reality
Devvit Redis exposes no native SET or LIST commands. Approved adaptations
(behavior + key names preserved, data type changed):
- user:{userId}:ghostbeats -> HASH (was SET). Claimed codes stored as fields.
- registry:firstwave -> ordered JSON STRING (was LIST). Append-ordered entries.
These are the canonical types going forward. Not a violation.
