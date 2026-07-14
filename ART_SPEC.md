# ART SPEC — In-Race Visual Pass

**Branch:** whichever branch ships (confirm with `git branch --show-current` first)
**Baseline:** 123 tests green · build clean
**Visual target:** `reference/IN_RACE_TARGET.png` — **screenshot the live game and compare against this image. Do not build from these words alone.**
**Deadline:** Wed Jul 15, NOON EDT internal / 9:00 PM EDT hard

---

## 0. WHY THREE PASSES FAILED

Previous agents built from *prose* and drew `fillGradientStyle` + `fillRoundedRect`.
That produces **styled rectangles, not art.** Phaser primitives are the ceiling.

**The unlock, now delivered:**
1. Real image assets (§1) — painted, style-consistent, correctly scaled.
2. An **image target in-repo** (`IN_RACE_TARGET.png`) — screenshot, open the
   target, compare, iterate. Words never converge. Images do.

---

## 1. ASSET MANIFEST

Install to `src/client/assets/sprites/`. All exported at **2x** intended in-game
size — set `scale 0.5` in Phaser so they stay crisp.

| File | Export size | In-game | Type | Notes |
|---|---|---|---|---|
| `ship.png` | 46×96 | 23×48 | Sprite | Origin **center**. Points up. Do not rotate the art — rotate the GameObject. |
| `thruster-flame.png` | 60×240 | 30×120 | Sprite | **REQUIRES `setBlendMode(Phaser.BlendModes.ADD)`.** Black background becomes invisible and gives free glow. Origin **top-center**, anchored at ship tail. Scale length with velocity; `alpha 0` when idle. |
| `drone.png` | 72×58 | 36×29 | Sprite | Hazards. Origin center. |
| `hull-heart.png` | 33×28 | 16×14 | Sprite | Hull pips in HUD. Lost pip → `setTint(0x555555)` + `alpha 0.35`. **Do not remove the pip** — an empty slot shows what you lost. |
| `canyon-rock.png` | 175×1010 | — | **TileSprite** | Verified seamless vertically. 175px covers a full visible wall on a 380 canvas — **no horizontal tiling needed.** Use twice; flip the right one horizontally (`setFlipX(true)`) so the walls aren't mirror-identical. |
| `track-surface.png` | 96×112 | — | **TileSprite** | Verified seamless on **both** axes. Tiles across the track width. |

Both textures were cut from Mike's own painting — the style is already consistent
with the target. **Do not recolor them.**

---

## 2. LAYER ORDER — build in this exact order

```
depth 0   canyon-rock TileSprite  (left)   x scrolls with track
depth 0   canyon-rock TileSprite  (right)  setFlipX(true)
depth 10  track-surface TileSprite         clipped to track geometry
depth 20  cyan glow edges                  <- Phaser Graphics IS CORRECT HERE
depth 30  bank markers (cyan L / amber R)  <- Graphics is correct
depth 30  boost gates (amber chevrons)     <- Graphics is correct
depth 40  drone hazards / hull pickups     <- Sprites
depth 50  thruster-flame (ADD)             <- under the ship
depth 51  ship                             <- Sprite
depth 100 HUD (clock / velocity / hull pips)
```

**Important:** glow lines, bank markers, and gate chevrons **should stay Phaser
primitives.** They are literally glowing lines — that is what primitives are good
at. The failure was drawing *rocks and ships* as rectangles, not lines as lines.
Do not replace them with images.

---

## 3. HARD CONSTRAINTS

- ❌ **Physics, collision bodies, hitboxes, telemetry, submit path: DO NOT TOUCH.**
  Sprites render at the **same x/y/rotation** the placeholders used. Art only.
- ⚡ **Instant retry <1s is sacred.** Preload **every** texture in the Boot scene.
  **Nothing loads mid-race.** Nothing added to the race loop costs >50ms.
- 📱 **380×600 logical canvas** (Phaser FIT). No overflow.
- 🚫 **No strobe, blink, or looping animation.** Calm motion only. The flash
  mechanic was already fixed — do not reintroduce camera flashes.
- 🎨 Do not recolor the assets. The palette is set by the painting.
- 📦 Commit **per asset group**, explicit paths, conventional commits.
- 🛑 **Stop for Mike's playtest after each group.** Agent reports are not verification.
- 🚫 **No self-merging — Mike merges.**

---

## 4. BUILD ORDER

Four checks (`type-check && lint && test && build`) + commit + **stop for playtest**
after each phase.

| # | Phase | Done when |
|---|---|---|
| 1 | Commit `IN_RACE_TARGET.png` to `reference/` + install assets to `src/client/assets/sprites/`, preload in Boot | Assets load, nothing renders yet, four checks green |
| 2 | **Ship + thruster** | Ship replaces the placeholder at identical position/rotation. Flame ADD-blends, scales with velocity, alpha 0 at rest. Retry still <1s. |
| 3 | **Canyon rock walls** | Both walls tile with no seam while scrolling. Right wall flipped. |
| 4 | **Track surface** | Tiles across track width, no seam, glow edges still read on top. |
| 5 | **Drone hazards + hull pickups** | Sprites at identical hitbox positions. |
| 6 | **HUD hull pips** | 3 hearts; lost pips tinted grey, not removed. |
| 7 | **Compare pass** | Screenshot live game at 380px → open `reference/IN_RACE_TARGET.png` → report deltas → fix. |

---

## 5. DEFINITION OF DONE

- [ ] Live screenshot at 380px is recognizably the target image
- [ ] Zero placeholder shapes remain in-race
- [ ] Retry measured **<1s** — no mid-race loading
- [ ] `git diff` on physics/collision/telemetry files is **empty**
- [ ] Test count **≥123**, all green, raw output pasted
- [ ] No strobe, no camera flash reintroduced
- [ ] Screenshots delivered for Mike's eyes

---

## 6. IF SOMETHING LOOKS WRONG

**Feedback protocol:** ask Mike for **specific deltas** — "the ship is too small,"
"the walls are too bright," "the flame is too long." Never "does this look good?"
"Not happy at all" cannot converge. A delta can.

**Known risk:** the ship is 23×48 in-game. If it reads too small against the
canyon, scale up to `0.6` (28×58) — the asset has the resolution for it. Report
before changing, don't guess.
