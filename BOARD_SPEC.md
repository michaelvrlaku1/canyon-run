# BOARD_SPEC.md — Board Refinement Spec (SectorBoard · Debrief · Leaderboards)

> **Status:** implementation brief for Codex. **Elevation, not redesign** — keep every
> existing theme token (navy/cyan/amber, Chakra Petch, 380×600). Nothing here changes
> gameplay or `src/client/scenes/Game.ts` (Codex owns that separately this session).
>
> **Target screens:** `SectorBoard.ts`, `Debrief.ts`, and a **new** Leaderboards screen
> (`Leaderboards.ts`, SPEC §9 S7). Shared tokens land in `theme.ts`; pure display logic
> stays in `viewModels.ts` (node-testable). These are **Phaser scenes** — the CSS-flavored
> cues in Mike's notes (gradients, box-shadow, `animation-delay`) are translated below into
> Phaser primitives (Graphics round-rects, additive glow sprites, tweens).
>
> **Source of truth:** Mike's mockup notes (2026-07-14), SPEC §6/§9, SPEC-v2.1-SAUCE §4/§5.
> Anything Mike didn't specify is marked **⚠️ ASSUMED** and needs his sign-off.

---

## 0. Constraints & non-goals

- **Do NOT touch** `src/client/scenes/Game.ts` or race-HUD rendering.
- **Do NOT change** the shared contract (`src/shared/api.ts`) — the data already supports all of this (`LeaderboardResponse { rows, ownRow }`, rows carry `rank/callsign/time/cai/route/landing/isSquadron/ghostRef`).
- Keep the four-check bar green (`type-check && lint && test && build`). New pure logic in `viewModels.ts` gets unit tests.
- Reuse the existing `COLOR`, `FONT`, `VIEW` tokens. Only **add** tokens (§1); don't restyle existing values.
- Preserve behavior already wired: injected callbacks, the live UTC countdown + rollover watcher, audio hooks (`sessionAudio`), IGNITION/RETRY thumb-zone positions.

---

## 1. Design tokens — additions to `theme.ts`

Add these alongside the existing `COLOR`/`FONT`. Do not modify existing keys.

### 1.1 New colors
```ts
export const COLOR = {
  // …existing…
  green: '#4ADE80',          // ⚠️ ASSUMED — stick-landing + LOCKED chip. Matches ROADMAP.html green.
  panelHi: '#141D33',        // ⚠️ ASSUMED — panel gradient top (already used as 0x141d33 in code)
  panelLo: '#0B1120',        // ⚠️ ASSUMED — panel gradient bottom
  youTint: '#2A2410',        // ⚠️ ASSUMED — amber-tint fill base for the YOU row gradient
} as const;
```

### 1.2 Type ramp (the 5-step scale — replaces ad-hoc per-element sizes)
```ts
export const TYPE = {
  hero:    { size: 44, weight: 700 },                    // final time, sector name — ONE per screen
  section: { size: 16, weight: 700 },                    // rank value, panel titles
  row:     { size: 12, weight: 500 },                    // leaderboard rows, stat values (700 for emphasis)
  label:   { size: 10, weight: 600, tracking: 0.2, caps: true }, // field labels
  meta:    { size: 9,  weight: 600, caps: true },        // hints, footnotes
} as const;
```
- **All numeric data uses tabular figures.** Chakra Petch: set `fontStyle` weight and, in the Phaser text style, rely on `letterSpacing` for tracking. For true tabular alignment, right-align numeric columns by `setOrigin(1, y)` on a fixed right anchor (Phaser has no `font-variant-numeric`; **fixed right anchors + monospace-narrow fallback give tabular behavior** — ⚠️ ASSUMED this is acceptable; Chakra Petch digits are near-tabular).
- `tracking: 0.2` (`.2em`) → Phaser `letterSpacing = round(size * 0.2)` px (label at 10px → ~2px).
- Provide a helper `applyType(textObj, step)` or a `textStyle(step, color)` factory so screens stop hand-passing sizes.

### 1.3 Layout tokens
```ts
export const RADIUS = 12;                 // ⚠️ ASSUMED 12 (Mike gave 12–14; pick 12 for tighter feel)
export const PANEL_PAD = 12;              // internal horizontal padding inside panels
export const ROW_H = 26;                  // leaderboard row height (keep existing 26px rhythm)
export const HAIRLINE = { color: 0x00D4FF, alpha: 0.16 };       // panel border
export const DIVIDER  = { color: 0x7E93B8, alpha: 0.09 };       // row divider (NO striping)
```

---

## 2. Panel treatment — how "refined depth" renders in Phaser

A reusable `panel(scene, x, y, w, h, opts)` helper should produce, back-to-front:

1. **Outer shadow** — *phone-level containers only* (the full-screen backing card, not every inner panel). Phaser has no CSS shadow; approximate with a slightly larger, blurred dark round-rect **or** a pre-baked 9-slice shadow texture at ~18% alpha, offset y+4. ⚠️ ASSUMED: one soft shadow on the root card is enough; inner panels rely on border + gradient for separation.
2. **Body** — `Graphics.fillRoundedRect(x, y, w, h, RADIUS)` filled with a **top-lit vertical gradient** `panelHi → panelLo` at 165°. Use `Graphics.fillGradientStyle(panelHi, panelHi, panelLo, panelLo, 1)` (top corners hi, bottom lo — Phaser gradients are 4-corner; a pure 165° tilt isn't native, so **vertical top→bottom is the approved approximation** ⚠️ ASSUMED).
3. **Hairline border** — 1px `strokeRoundedRect` in `HAIRLINE` (cyan @ .16).
4. **Hero-panel inner glow** — sector plate + result panel only: an additive-blend soft radial sprite (cyan for the sector plate, amber for the result/medal panel) placed *behind* the panel body, clipped to roughly the panel bounds, low alpha (~0.10–0.14). Bake one soft radial PNG (256px) tinted at runtime; `setBlendMode(ADD)`. ⚠️ ASSUMED asset: a single reusable soft-radial texture generated at boot via `scene.make.graphics` → `generateTexture`, so no art dependency.
5. **Row dividers** — 1px lines in `DIVIDER` between leaderboard rows. **No striping, no alternating fills.**

Standardize corner radius, border, and gradient across all three screens via this one helper so they read as one system.

---

## 3. Leaderboard grid — the shared component

A single `renderLeaderboardRow(scene, row, y, ctx)` used by **both** the S7 full board and the SectorBoard mini-board, so columns line up everywhere.

### 3.1 Column layout (fixed order, left→right)
Inner content width = panel width − 2·`PANEL_PAD`. Worked example for a full-safe row (inner width ≈ **328px**):

| Col | Width | Align | Anchor (x within inner row, left=0) | Content |
|---|---|---|---|---|
| rank | 22 | right | rank text origin(1,·) at **x=22** | `row.rank` (tabular) |
| pilot | 1fr | left, **ellipsis** | x=**30** → clip at x=**196** | `markCallsign(callsign, isSquadron)` |
| route | auto (pill) | center | pill centered ~**x=222** | route badge (§3.3) |
| landing | ~14 | center | icon origin(0.5,·) at **x=258** | landing glyph (§3.2) |
| time | 58 | **right** | time text origin(1,·) at **x=316** | `time.toFixed(2)+'s'` (tabular) |
| ghost | 20 | center | icon origin(0.5,·) at **x=328** | 👻 if `ghostRef` (§3.4) |

- Gaps: **8px** between columns (baked into the anchors above). ⚠️ ASSUMED exact anchors — tune to the real glyph metrics; the **order and alignment are the contract**, the pixels are a starting point.
- pilot column **must ellipsize** (`setText` + measure, or Phaser `setWordWrapWidth` won't ellipsize — implement a truncate-with-`…` helper in `viewModels.ts`, unit-tested).
- Column x-anchors live as a shared `LB_COLS` constant so mini-board and S7 stay identical.

### 3.2 Landing icons — unified everywhere (SectorBoard, Debrief, S7)
Replace the current color-inherits-row behavior. `landingCell(landing)` returns glyph **and** color:
| Landing | Glyph | Color |
|---|---|---|
| `stick` | ◆ | `COLOR.green` |
| `crash` | ✕ | `COLOR.red` |
| `skip` | – | `COLOR.dim` |
| missing/unknown | (blank) | — |

Extend the existing `landingIcon()` in `viewModels.ts` into `landingCell()` returning `{ glyph, color }`; keep `landingIcon()` as a thin wrapper for callers that only need the glyph. Unit-test the mapping.

### 3.3 Route pill badge
- Route string (`L-R`, `R-R`) in a small rounded pill: `Graphics.fillRoundedRect` radius 6, fill `panelHi`, 1px `HAIRLINE`, `TYPE.row` weight 600 text centered, color = row color. Height ~16px, horizontal pad 6px. Empty route → no pill.

### 3.4 Ghost column affordance
- Show 👻 **only** on rows with `row.ghostRef`. Make the glyph interactive (`setInteractive`, `useHandCursor`), tap → `ctx.onLoadGhost(row.ghostRef)` (injected callback; plays `sessionAudio.play('uiTap')`). ⚠️ ASSUMED callback name `onLoadGhost`; wire to the existing podium-ghost load path.
- Non-ghost rows leave the column empty (no placeholder).

### 3.5 Row states
- **Normal (human):** callsign `COLOR.text`, `TYPE.row` weight 500.
- **Squadron (BEST TIME only):** callsign dimmed to `COLOR.muted`, whole row `alpha ~0.7`, `◇` marker already handled by `markCallsign()`. Squadron rows never appear on FIRST RUN or WEEKLY.
- **YOU row:** amber left-bar (3px inset round-rect, `COLOR.amber`), amber-tint fill gradient (`youTint → panelLo`), callsign `COLOR.amber` weight 700. **Always pinned** (see §4.2 / §5.3) even when outside the top 50.

---

## 4. Screen: Leaderboards (NEW — `Leaderboards.ts`, SPEC §9 S7)

### 4.1 Structure (top → bottom)
1. **Header** — back affordance (`‹ BOARD`, top-left, returns to SectorBoard via injected `onBack`) + title `LEADERBOARDS` (`TYPE.section`, centered).
2. **Tab bar** — three tabs: **FIRST RUN** (default) · **BEST TIME** · **WEEKLY**.
   - Active tab: cyan underline (2px) + text `COLOR.cyan` weight 700. Inactive: `COLOR.muted`.
   - Tab row is a `panel`-less strip with a hairline under it.
   - Tapping a tab calls `onSelectBoard('first'|'best'|'week')` — the scene refetches/re-renders that board's rows. ⚠️ ASSUMED the scene owns fetching via `/api/leaderboard?board=…`; if data is pre-injected per board, accept a `boards: Record<board, LeaderboardResponse>` map instead. Confirm wiring model.
3. **Column header row** — `TYPE.label` caps: `# · PILOT · ROUTE · ◆ · TIME · 👻` aligned to `LB_COLS`. On WEEKLY, columns change (§4.3).
4. **Scrollable row list** — the board rows.
5. **Pinned YOU row** — fixed footer, always visible (§4.2).

### 4.2 Scrolling & the pinned YOU row
- The board can be up to **top 50 + squadron**; the 380×600 viewport shows ~10–12 rows. **Make the list scrollable** and keep the YOU row **pinned as a fixed footer**, visually divided from the scroll area by a hairline.
- ⚠️ ASSUMED scroll approach: a masked container (`scene.add.container` + `geometryMask`) dragged by pointer, with clamped bounds; wheel on desktop. Keep it dead-simple — no momentum/bounce needed. Scroll must never affect retry latency (this screen isn't in the retry path, so it's fine).
- If `ownRow` is null (player hasn't run today), the footer shows a muted `— FLY TODAY'S SECTOR TO CLAIM YOUR ROW —` (`TYPE.meta`). ⚠️ ASSUMED copy.

### 4.3 Per-tab column variants
- **FIRST RUN** & **BEST TIME**: full grid from §3.1 (rank · pilot · route · landing · time · ghost). FIRST RUN = humans only (no ◇ rows, no ghost-load on squadron since there are none). BEST TIME = squadron interleaved + marked.
- **WEEKLY**: time/route/landing don't apply. Column set becomes **rank · pilot · CAI** (CAI right-aligned, `TYPE.row` weight 700, tabular). No route/landing/ghost columns. ⚠️ ASSUMED weekly layout (SPEC §6.5 gives weekly = sum of best-5 CAI; rows carry `cai`). Header row: `# · PILOT · CAI`.

### 4.4 Empty / loading states
- **Loading:** a single centered `TYPE.meta` `LOADING BOARD…` (no spinner loop — banned motion). ⚠️ ASSUMED.
- **Empty board (no finishers yet):** `TYPE.meta` `NO PILOTS ON THE BOARD YET — BE FIRST.` ⚠️ ASSUMED copy.

---

## 5. Screen: SectorBoard elevation (`SectorBoard.ts`)

Keep all current behavior (plate, countdown, nemesis chip, yesterday/tomorrow panels, IGNITION/SHARE, rollover). Apply the elevation:

### 5.1 Sector plate = hero panel
- Wrap the sector header + elements in a **hero panel** (§2: gradient, hairline, cyan radial glow behind). Sector name uses `TYPE.hero` **only if** it's the single hero on this screen — but the countdown and mini-board compete. ⚠️ ASSUMED: on SectorBoard the **First Run chip is the centerpiece**, so the sector name stays `TYPE.section` (16/700), not hero; reserve `TYPE.hero` for Debrief's final time. Confirm which element is "the one hero" on SectorBoard.

### 5.2 First Run chip (centerpiece) — see §6 for full state spec
Prominent panel above/near IGNITION.

### 5.3 Inline mini-board
- Replace the current 5-row inline board with a **mini-board**: **top 2 rows + pinned YOU row**, using the shared `renderLeaderboardRow` (identical columns to S7).
- Below it: a **`Full board ▸`** link (`TYPE.label`, cyan, interactive) → `onOpenLeaderboards()` (injected; launches `Leaderboards` scene, default FIRST RUN tab). ⚠️ ASSUMED callback name.
- Mini-board header uses the current board context (still BEST TIME on the board, per SPEC — ⚠️ ASSUMED the mini-board mirrors BEST TIME as today; confirm whether the mini-board should show FIRST RUN to match S7's default).

### 5.4 Retirement footer
- Keep the retirement line (`TYPE.meta`), unchanged copy.

---

## 6. First Run chip — two states (SectorBoard centerpiece)

A `firstRunChip(scene, x, y, state)` panel. `state` derives from `userDayState` (has the player set a First Run today? the immutable first time + landing).

| | NOT FLOWN | LOCKED |
|---|---|---|
| Accent | `COLOR.amber` | `COLOR.green` |
| Icon | ⚿ | ⚿ |
| Label (`TYPE.section`) | `First Run · One Shot` | `First Run · Locked` |
| Sub (`TYPE.meta`) | `Not yet flown — recorded forever` | `{firstTime}s {landingGlyph} — immutable` |
| Panel border | hairline in accent | hairline in accent |

- LOCKED sub example: `31.15s ◆ — immutable` (landing glyph + color from §3.2).
- Add a pure `firstRunChipState(userDayState)` to `viewModels.ts` returning `{ status: 'notflown'|'locked', timeText?, landing? }`, unit-tested against fixtures. ⚠️ ASSUMED the first-run fields live in `userDayState` (`firstTime`/`firstLanding`) per the Redis schema (SPEC §7); confirm the exact keys the client receives.

---

## 7. Debrief elevation (`Debrief.ts`)

Keep all content and the RETRY/SHARE thumb-zone positions. Apply:
- Final time = the screen's **one `TYPE.hero`** (44/700), inside a **hero panel** with an **amber** radial glow (medal/result energy).
- Medal / near-miss panel: use the shared `panel` treatment (gradient + hairline), amber border retained.
- Landing line: use the unified `landingCell` color mapping (§3.2) — stick now renders **green**, not cyan.
- Nemesis line, run label, secondary buttons: restyle to the type ramp (`runLabel` → `TYPE.section`; nemesis → `TYPE.row`/`TYPE.label`), no layout change.
- Motion: final time + medal panel do a **one-time** fade/scale-up on load (§8). No looping.

---

## 8. Motion spec (calm only — Phaser tween equivalents)

**ALLOWED:**
- **One-time entrance:** staggered fade-up of leaderboard rows and panels on scene `create`. Phaser: per row, tween `alpha 0→1` + `y +8→target` over ~500ms, `ease: 'Sine.easeOut'`, staggered `delay = index * 50ms`. No repeat.
- **Countdown tick:** smooth text update every 1s, tabular, **no blink/flash** (current implementation already just `setText`s — keep it).
- **Button press feedback:** on `pointerdown`, a one-shot scale `1→0.96→1` (~90ms) or a brief bg flash. No persistent state.
- **Ignition breathing (OPTIONAL, the only ambient loop):** ONE slow box-shadow-equivalent — an additive glow sprite behind IGNITION tweening `alpha`/`scale` over **3.6s**, `ease: 'Sine.easeInOut'`, `yoyo: true`, `repeat: -1`. **Mark it behind a flag** (`opts.breathe`, default on but trivially disableable). This is the sole exception to the no-loops rule.

**BANNED (do not implement anywhere):**
- Any `repeat: -1` / `yoyo` loop **except** the single Ignition breathe above.
- Alpha pulsing / strobe / blinking cursors / looping glows on panels, rows, chips, nemesis, or countdown.
- Entrance animations that re-trigger on data refresh (fade-up runs **once per scene create**, not per tab switch — ⚠️ ASSUMED; if tab switches should re-stagger, that's a fast one-shot, still no loop).

**Hard rule:** none of this touches the race/retry path, but keep the ethos — nothing ambient that draws the eye during play. Instant retry remains sacred.

---

## 9. Data mapping (no contract changes)

| UI element | Source |
|---|---|
| S7 rows / mini-board | `GET /api/leaderboard?board=first\|best\|week` → `LeaderboardResponse { rows, ownRow }` |
| YOU row | `ownRow` (pinned; may be outside `rows`) |
| Squadron marking | `row.isSquadron` (+ `markCallsign`) |
| Ghost column | `row.ghostRef` present |
| Landing cell | `row.landing` → `landingCell()` |
| Route pill | `row.route` |
| Weekly CAI | `row.cai` |
| First Run chip | `daily.userDayState` first-run fields (⚠️ confirm keys) |
| Debrief hero + medal | `SubmitRunResponse` (`finalTime`, `medal`, `landing`, `isFirstRun`, `nemesis`) |

New injected callbacks (all optional, mock-friendly, same pattern as today):
`onOpenLeaderboards`, `onBack`, `onSelectBoard(board)`, `onLoadGhost(ghostRef)`. ⚠️ ASSUMED names.

---

## 10. Acceptance criteria (Codex self-check before handing back)

- [ ] `theme.ts` gains the type ramp + tokens; screens no longer hand-pass ad-hoc sizes (all text goes through the ramp).
- [ ] One shared `renderLeaderboardRow` + `LB_COLS` used by both mini-board and S7; columns align pixel-for-pixel.
- [ ] Landing icons unified (◆ green / ✕ red / – dim) on SectorBoard, Debrief, and S7.
- [ ] S7 built: three tabs, FIRST RUN default, scrollable list, **YOU row always pinned** at bottom, WEEKLY shows CAI variant, FIRST RUN/WEEKLY contain **zero ◇ squadron rows**.
- [ ] SectorBoard: mini-board (top 2 + YOU) + `Full board ▸` link opening S7; First Run chip renders both NOT FLOWN (amber) and LOCKED (green) states.
- [ ] Debrief: final time is the single hero in an amber-glow hero panel; stick landing renders green.
- [ ] Panels: 12px radius, top-lit gradient, cyan hairline, hero glows, 1px dividers, **no striping**.
- [ ] Motion: staggered one-time fade-up on load, smooth tabular countdown, press feedback, **at most one** ambient loop (Ignition breathe, flagged). Grep confirms no other `repeat: -1`/`yoyo`.
- [ ] New pure logic (`truncateWithEllipsis`, `landingCell`, `firstRunChipState`, any column math) unit-tested in `viewModels.test.ts`.
- [ ] Four-check bar green. `Game.ts` untouched (`git diff --stat` shows no change to it).

---

## 11. ⚠️ ASSUMED — items needing Mike's sign-off

1. **Green hex** `#4ADE80`, **panelHi/Lo** `#141D33`/`#0B1120`, **youTint** `#2A2410`.
2. **Radius = 12** (from the 12–14 range).
3. **Gradient direction:** vertical top→bottom approximating 165° (Phaser 4-corner gradient limit). Radial hero glows via a runtime-generated soft-radial texture (no art dependency).
4. **Shadow** only on the root phone-level card, not inner panels.
5. **Tabular numerals** achieved via fixed right-anchors (Phaser has no `font-variant-numeric`); relies on Chakra Petch near-tabular digits.
6. **SectorBoard's single hero** is the First Run chip, so the sector name stays `TYPE.section` (not 44px hero). Confirm.
7. **Mini-board mirrors BEST TIME** (as today) vs FIRST RUN (to match S7 default).
8. **WEEKLY column set** = rank · pilot · CAI.
9. **Scroll** = simple masked-container drag, no momentum; YOU row a fixed pinned footer.
10. **Callback names** (`onOpenLeaderboards`, `onBack`, `onSelectBoard`, `onLoadGhost`) and **whether S7 fetches per-tab** vs receives a pre-injected `boards` map.
11. **First-run `userDayState` keys** the client actually receives (`firstTime`/`firstLanding`?).
12. **Copy** for empty/loading/no-own-row states.
13. Whether **tab switches re-stagger** the fade-up (one-shot) or render instantly.
