# OVERNIGHT_GOAL.md — Boards Build

Branch: feat/boards-overnight. You are NOT on main. Never checkout main.
Never merge. Never push. Main is the submission parachute.

Baseline: 125 tests green.
Spec: BUILD_SPEC_S6_S7.md sections 3.1 and 3.2 are authoritative for content.
(Ignore its stale client/board-refinement branch header.)

## GOAL
No dead buttons. FULL BOARD, LEADERBOARDS, ROUTE REPORT (SectorBoard) and
ROUTE REPORT (Debrief) each open a real overlay built from existing components
and already-fetched data.

## HOW TO WORK
Running unattended. No one will answer questions.
1. Read this file and BUILD_SPEC_S6_S7.md.
2. Check which ACCEPTANCE criteria already pass. Do not redo finished work.
3. Continue the build. Commit each completed phase.
4. Run all four checks after every phase.
5. When every ACCEPTANCE criterion passes, reply exactly: GOAL COMPLETE
6. If blocked on a decision, reply exactly: BLOCKED: <one line> and stop.
   Do not guess. Do not invent a data source. Do not fabricate.

## HARD CONSTRAINTS
- Never checkout main. Never merge. Never push.
- No new Phaser scenes. Overlays mount inside existing scenes.
- No new server endpoints. Use data already in the /daily payload.
- Do not touch physics, collision, telemetry, submit path, src/server, src/shared.
  git diff main...HEAD -- src/server src/shared must stay EMPTY.
- Never git add -A. Explicit paths only.
- Instant retry stays under 1s. Nothing loads mid-race.
- 380px viewport. No overflow. Word-wrap everything.
- Hit targets >=44x44px, on the panel, not the text.
- No strobe, blink, or looping animation.
- In-universe military-academy voice.

## BUILD ORDER
1. Export Ghost verification - report only, no code
2. S7 Full Board overlay (3.1) - commit: feat(ui): add full board overlay
3. Wire FULL BOARD + LEADERBOARDS to same overlay
4. S6 Route Report overlay (3.2) - commit: feat(ui): add route report overlay
5. Wire both ROUTE REPORT triggers to same overlay
6. Copy pass

If a phase cannot be completed: REMOVE that button's affordance entirely rather
than leaving it dead, commit that, and continue. A missing button beats a broken
one. Note removals in your final message.

## ACCEPTANCE - verify each with a command, never from memory
- FULL BOARD has a callback AND a destination, or its affordance is removed
- LEADERBOARDS has a callback AND a destination, or removed
- ROUTE REPORT (SectorBoard) has a callback AND a destination, or removed
- ROUTE REPORT (Debrief) has a callback AND a destination, or removed
- Full Board has BOTH tabs: FIRST RUN (default) and BEST TIME
- Full Board renders rows from the existing /daily payload, no new fetch
- Route Report shows all 4 route combos with field percentages, derived from
  the route field on existing board entries, no new fetch
- Every overlay has an empty state, never a blank panel
- Every overlay closes via X AND Escape AND tap-outside, all one handler
- grep -n "scene.start\|scene.launch" src/client/game.ts shows NO new scenes
- git diff main...HEAD -- src/server src/shared is EMPTY
- New tests cover: overlay opens, tabs switch, empty state renders, close works
- Test count >125, all green
- type-check && lint && test && build all pass

## FINAL MESSAGE
GOAL COMPLETE
Commits: <list>
Tests: <count>
Buttons wired: <list>
Buttons removed: <list, or none>
UNVERIFIED: live appearance requires Mike's playtest

Never fabricate proof. If something cannot be verified, say UNVERIFIED and why.
