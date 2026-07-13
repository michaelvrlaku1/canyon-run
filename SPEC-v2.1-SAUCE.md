# SPEC-v2.1-SAUCE.md — The Sauce Pack (addendum to SPEC v2 — both are law)
**Status: LOCKED. Build priority: P0 items ship or we don't submit. Animations are P2.**

---

## 0. Priority Ladder

```
P0 (mandatory):  Instant Retry · Phantom Squadron · Nemesis System · Result Card
                 · Near-Miss Copy Rules · Countdown Clock
P1 (strong):     Tomorrow Tease · Rivalry Scoring depth · Sector Retirement framing
P2 (if time):    Animation flourishes (§8)
```

---

## 1. INSTANT RETRY (P0 — promoted to Day 1 acceptance criterion)

- From SHIP DESTROYED / finish / any end state → **one tap, < 1.0s to moving ship.**
- No menu bounce, no fade longer than 250ms, no re-fetch (SectorDef cached client-side).
- Retry button is thumb-zone fixed (bottom-right), same position on every end screen.
- Desktop: `R` key. Mobile: also double-tap anywhere on the death stamp.
- Preload/reset strategy: track objects pooled, never destroyed/reconstructed between runs.
- **Acceptance test (Day 1, same tier as drift feel): 10 consecutive retries, median
  death→moving < 1.0s, zero jank frames.**

---

## 2. PHANTOM SQUADRON — 5 seeded AI ghosts per day (P0)

### 2.1 The canon (copy this framing exactly — never present them as human)
The Phantom Squadron are Space Command's AI instructor pilots. They fly every sector
first. Beating them is the curriculum. Their rows carry a distinct insignia (◇) and
the tag `SQDN`. In-universe intro line (briefing panel 2 or Sector Board first-visit
tooltip): *"The Phantom Squadron has already flown today's sector. Hunt them down."*

### 2.2 The roster (fixed personas, stable forever — they become characters)
| Callsign | Tier | Target time (vs par) | Personality (flavor only) |
|---|---|---|---|
| ◇ ROOKIE-9 | Floor | 1.30 × par | the beatable one — everyone's first kill |
| ◇ VESPER | Bronze | 1.18 × par | steady, takes the safe fork |
| ◇ HALCYON-R | Silver | 1.04 × par | clean racer, skips the Landing |
| ◇ NOVA-6 | Gold | 0.94 × par | aggressive, danger routes, sticks Landings |
| ◇ WRAITH | Ceiling | 0.885 × par | near-perfect line; beating WRAITH is an event |

Exact times per day: `tier × par(route)` ± seeded jitter of ±1.5% so they're never
round numbers. WRAITH must remain beatable by a great human run (0.885 sits just
under gold at 0.91 — tight but real).

### 2.3 Synthetic telemetry (how their ghosts exist without simulating AI)
Ghost telemetry is generated server-side at SectorDef creation, deterministically:
1. Pick the phantom's route (seeded per persona rule: VESPER always safest signage;
   NOVA-6 always dangerest; others seeded).
2. Follow the track **centerline** of that route, offset by a seeded low-frequency
   lateral wobble (±12–20% of channel half-width; tighter wobble for higher tiers).
3. Speed profile: base speed scaled to hit the target time, with slow-in/fast-out
   modulation around curvature (higher tiers modulate less — they look smoother).
4. Sample to the standard ghost format `[t, x, d]` @10Hz, delta-encode. Same
   renderer as human ghosts, amber-tinted with ◇ badge.
5. NOVA-6 and WRAITH telemetry includes the Landing (stick). Others fly by.
Store under `ghost:sqdn:{date}:{callsign}`. Generated once, cached with SectorDef.

### 2.4 Leaderboard integration rules
- Squadron rows appear on **BEST TIME** interleaved by time, visually marked (◇ +
  dimmer row style). They are **excluded from FIRST RUN** (that board is sacred —
  humans only) and excluded from Weekly Championship.
- They never bump a human out of the top 50 (board renders top 50 humans + squadron
  interleaved as extra rows).
- Tapping a squadron row loads their ghost, same as podium ghosts.
- Beating each phantom (first time each day) = +10 CAI each; beating WRAITH = +40
  CAI + "WRAITH SLAYER" stamp on the result card that day.

---

## 3. NEMESIS SYSTEM (P0) + RIVALRY SCORING (P1 depth)

### 3.1 Nemesis assignment
- **Nemesis = the entity (human or phantom) immediately above you on today's BEST
  TIME board.** Squadron guarantees a nemesis exists from your very first finished run.
- Computed server-side on every submit; returned in the submit response:
  `nemesis: { callsign, isSquadron, time, gap }`.
- Displayed EVERYWHERE the player looks between runs:
  - Debrief: `▲ 0.22s BEHIND: HALCYON-R ◇` (one line, amber, under final time)
  - Sector Board: nemesis chip with live gap
  - Race screen (P1): tiny nemesis gap indicator at each checkpoint split
    (`vs HALCYON-R: −0.1s` under the par split)

### 3.2 Beating your nemesis
- Overtake on the board → **RIVALRY BONUS +25 CAI**, "NEMESIS DOWN" stamp on the
  debrief (0.6s, amber slam, unique sting M7-variant), then the NEXT entity above
  becomes your nemesis immediately: `NEW NEMESIS: DUSTRUNNER — 0.84s AHEAD`.
- Rivalry chain counter for the day: `RIVALS DOWN TODAY: 3` on Sector Board.
- Human-specific spice (P1): if your nemesis is human and they retake the spot
  later, next session shows `HALCYON-R TOOK IT BACK. ▲ 0.15s.` (computed lazily on
  load by comparing stored nemesisBeaten list vs current board — no push needed).

### 3.3 Rivalry scoring & records
```
+10 CAI  per phantom first-defeated per day (×5 available)
+40 CAI  WRAITH bonus (replaces the +10 for WRAITH)
+25 CAI  per nemesis overtake (max 8/day to prevent farming via sandbagging)
Profile lifetime stat: rivalsDefeated (shown on rank plate)
Result card line when relevant: "☠ 4 RIVALS DOWN"
```

### 3.4 Data (Redis deltas)
```
user:{id}:day:{date}  += { nemesisId, rivalsDownToday, phantomsBeaten (bitmask 5) }
user:{id}:profile     += { rivalsDefeated }
daily:{date}:sqdn     STRING JSON [5 phantom entries: callsign, time_ms, route, landing, ghostRef]
```
Endpoint delta: `/api/submit-run` response gains `nemesis`, `rivalry` objects;
`/api/daily` gains `squadron` array.

---

## 4. THE RESULT CARD (P0 — the Wordle move)

One tap on [SHARE] (debrief + Sector Board after playing) → clipboard + native share
sheet where available. **Exact format, no deviations:**

```
CANYON RUN — SECTOR {code}: {NAME}
🚀 {FIRST RUN|BEST} {time}s · route {L-R} · {◆ stuck the landing|✕ hard contact|– fly-by}
{medal line — see near-miss rules below}
{☠ N RIVALS DOWN — only if N ≥ 1}{ · WRAITH SLAYER — if earned}
👻 race me: {ghost code}
```

Rules: max 5 lines; emojis exactly as shown (they're the visual signature in a
comment feed); no URLs; ghost code line auto-omitted if export unavailable.
The card IS the marketing. Every element earns its line: name (intrigue),
First Run (stakes), route (debate), medal gap (near-miss), rivals (drama),
code (playable challenge).

---

## 5. NEAR-MISS COPY RULES (P0 — psychology layer, mostly copy)

Never state a result without its distance to the next tier:
```
Gold:          "🥇 GOLD — {gap}s CLEAR OF NOVA-6"       (or "SECTOR RECORD" if #1 human)
Silver:        "🥈 SILVER — {gap}s FROM GOLD"
Bronze:        "🥉 BRONZE — {gap}s FROM SILVER"
No medal:      "{gap}s FROM BRONZE"
DNF:           "SHIP LOST AT {pct}% — {checkpoint splits survived}"
```
- Gap always to 2 decimals; near-miss gaps < 0.5s render in amber + slight pulse.
- Debrief, result card, leaderboard tooltip: all use these strings verbatim.
- DNF debrief always shows how far they got — progress framing, never pure failure.

---

## 6. COUNTDOWN + TOMORROW TEASE + RETIREMENT (P0/P1)

- **Countdown (P0):** `NEXT SECTOR IN 07:42:13` ticking live on Sector Board and on
  the debrief after the daily set is complete. Server time only.
- **Tomorrow Tease (P1):** post-debrief panel:
  `TOMORROW — SECTOR {code}: ██████████ · CONFIRMED: {element} · [VOTE DECIDING: ❄ vs ⚫]`
  Sector code is real (seeded), name redacted. Redaction lifts at 00:00 UTC.
- **Retirement framing (P1, copy only):** Sector Board footer:
  `THE {NAME} RETIRES AT 00:00 UTC — FIRST RUNS ARE FOREVER.`

---

## 7. NAMING CANON (free — enforce in copy pass)
Named features are referred to by name in ALL UI copy, always title-cased in-world:
The Landing · First Run · Ghost Protocol · Phantom Squadron · One-Hull Sunday ·
Mirror Monday · Rivalry Bonus · The {Sector Name}. Never generic synonyms.

---

## 8. ANIMATION FLOURISHES (P2 — only after all P0/P1 green)
Build order if time remains:
1. **Nemesis overtake moment:** when a run's projected time passes the nemesis mid-race
   (comparable at checkpoints), flash their callsign struck-through at the split.
2. **Fork commit flash:** chosen route name slams in for 0.4s at commitment ("SIDEWINDER").
3. **WRAITH kill sequence:** 1s slow-mo + desaturation + ◇ shatter particle on the stamp.
4. Squadron ghost trails: slightly ethereal particle wake (distinguishes AI ghosts at a glance).
5. Sector plate parallax shine on the Board.
None of these may add >50ms to retry latency — instant retry outranks all animation.

---

## 9. Day-Plan Integration
- Day 1: Instant Retry criterion added to feel gate.
- Day 3 (meta day): Phantom Squadron generation + board integration · Nemesis core ·
  Near-miss strings · Countdown · Result Card.
- Day 4: Rivalry depth (chains, took-it-back, checkpoint nemesis splits) · Tease.
- Day 5: §8 animations only if the board is green; copy pass enforces §5 + §7.
- QA additions (append to QA_TARGETS.md D3): verify squadron times = tier×par ±1.5%,
  verify FIRST RUN board contains zero ◇ rows, verify nemesis always exists after
  one finished run, verify +25 rivalry caps at 8/day, verify retry median < 1.0s.
```
