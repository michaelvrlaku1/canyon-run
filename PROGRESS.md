# PROGRESS LOG — Canyon Run

## Day 1 — Racer feel (`client/racer-feel`)

Built the client-only empty-track feel slice:

- One fixed, hand-shaped 5,200px winding canyon corridor. No forks, seed, elements,
  ghosts, meta, leaderboard, or server calls.
- Always-burning ship with zero-drag inertia, drift/grip steering, and speed cap using
  `PHYSICS` from `src/shared/constants.ts`.
- Hold either screen half to bank on touch. Desktop controls are A/D or arrow keys.
- Wall contact removes about 40% of speed, removes one hull pip, starts the shared
  scrape invulnerability window, emits pooled amber sparks, and shakes the camera.
  The third scrape ends the run with `SHIP DESTROYED`.
- Crossing the amber finish line ends the run and shows the elapsed time.
- End states reset the same live scene and pooled objects. Retry is fixed in the
  bottom-right thumb zone, R works on desktop, and a double-tap on the end stamp
  retries. There is no menu, fade, fetch, or scene reconstruction.
- Navy/cyan/amber tactical presentation sized for a 380 × 600 mobile viewport.

Verification completed:

- Production build: pass
- Strict TypeScript project check: pass
- ESLint: pass

### Phone playtest steps

1. Open the current Devvit playtest post on your phone and tap into expanded mode.
2. Confirm the ship is already moving; there should be no start menu.
3. Hold the left half of the screen through one bend, release, then hold the right
   half. Check that momentum carries the ship sideways while its nose changes course.
4. Scrape a wall once. Confirm the speed drops sharply, one hull diamond empties,
   amber sparks fire, and the view bumps briefly. Stay against the wall and confirm
   hull does not drain continuously during the short invulnerability window.
5. Scrape three separate times. Confirm `SHIP DESTROYED` appears.
6. Tap the cyan `RETRY` control at bottom-right. The ship must be moving again in
   under one second with no menu or loading screen.
7. Destroy and retry 10 times. Watch for any stutter; the target is a median retry
   under one second with zero visibly janky frames.
8. On another death, double-tap the `SHIP DESTROYED` stamp and confirm it retries.
9. Complete the corridor and confirm `RUN COMPLETE` plus a time. Retry directly from
   that finish state as well.
10. On desktop, repeat steering with A/D and arrow keys, then press R from an end
    state to confirm keyboard retry.

### Repository setup note

This branch was created before the Devvit scaffold commits and therefore does not
contain the tracked root `package.json`, Vite config, or server scaffold. Client code
was verified against scaffold commit `af9ef36` in an isolated worktree without
modifying server/shared files. Integrate this branch onto the scaffold-bearing branch
before the root-level `npm run build` / live playtest can consume it normally.
