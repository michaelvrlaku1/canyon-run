# DEVPOST_DRAFT.md — Canyon Run: Daily Sectors

> Copy-paste-ready Devpost submission for Reddit's **"Games with a Hook"** hackathon.
> Lead line is the pitch — do not bury it. Sections map to Devpost's standard fields.

---

## Tagline (one line — the hook)

**Canyon Run is a daily seeded drift time-trial with route forks + asynchronous rivalry — one canyon, same for every pilot, every day, inside a Reddit post.**

---

## Elevator pitch (Devpost summary field, ~200 chars)

A daily seeded drift time-trial with route forks and asynchronous rivalry. Every pilot flies the *same* canyon each day, picks a fork, guns for the leaderboard, then hands the next pilot a ghost to chase. Built on Phaser.

---

## Inspiration

Wordle proved that **one shared puzzle a day** beats infinite content: the scarcity is the engine. We wanted that daily-ritual pull for a *reflex* game, not a word game — something you can lose in under a minute and want to immediately re-run.

Racing games usually isolate you against a clock. We asked: what if the clock were *shared*? Same seeded canyon for everyone on Earth each day, so your 33.41s is directly, brutally comparable to the pilot above you. Add branching routes so there's an argument worth having ("is the short fork actually faster?"), and asynchronous ghosts so the rivalry keeps running while you're asleep. That's Canyon Run.

## What it does

**The core loop:** Open the Reddit post → you're already moving (no menu, no start button) → hold either half of the screen to bank the ship through a winding canyon → hit a **fork** and commit to a route → cross the finish → optionally nail **The Landing** for a time bonus → read your Result Card → retry instantly, or hunt the pilot one row above you.

**Key mechanics:**
- **Daily seeded sector** — `seed = xmur3("SC-RUN-" + YYYY-MM-DD)`. The track graph, hazards, fork shapes, sector name, and par times all derive from that one seed via pure functions. Same date → identical canyon on every device, worldwide. No two players get an unfair track.
- **Route forks (the core innovation)** — the canyon splits into parallel channels that re-merge. A commitment line locks your branch; fork signage (length bar + danger pips) reads at top speed. Safe-long vs danger-short is a real decision, and one **hidden line** per day rewards the pilot who finds the perfect racing line nobody signposted.
- **Two leaderboards, one sacred** — **Best Time** (unlimited retries) and **First Run** (your very first attempt of the day, locked forever). First Run is the culture engine: you only get one shot at it, so it's the honest board.
- **The Landing** — a risk/reward docking finish. Stick it (−2.5s) or crash it (+3.0s) or fly by (safe). The whole run can swing on the last four seconds.
- **Phantom Squadron** — five deterministic AI instructor pilots (ROOKIE-9, VESPER, HALCYON-R, NOVA-6, WRAITH) fly every sector first. Beating them is the curriculum. WRAITH sits just under gold — killing it is an event.
- **Nemesis rivalry** — whoever sits immediately above you on today's board is your Nemesis. Overtake them and the next pilot up becomes your Nemesis instantly. The rivalry never runs out of a target.
- **Ghost codes** — every run exports a compressed telemetry ghost (`SC-RUN:260712-K3F9QZ`). Paste it in the comments and another pilot can race your exact line, days later. Asynchronous rivalry with no servers-to-servers matchmaking.
- **Tomorrow Vote** — after a run you vote on tomorrow's hazard from a seeded pair. The winning element is injected into the next day's generation. Players literally shape the next sector.

## How we built it

**Stack:** Devvit Web + **Phaser 3** (Arcade-style custom physics) + Devvit Redis. TypeScript end to end. Zero external services, zero external URLs — everything runs inside Reddit.

- **Phaser** renders the canyon, the ship, the seeded hazards, the fork signage, and every ghost — human, personal-best, and Phantom Squadron — through **one telemetry replay renderer**. Ghosts are sampled `[t, x, d]` at 10Hz, delta-encoded and quantized to ≤2.5KB, so a whole rival run fits in a comment-pasteable code.
- **Physics is deterministic and drift-first:** engine always on, velocity lerps toward facing (grip model), so the feel is momentum-carry drift, not on-rails steering. Constants live in a single shared source of truth and were frozen after a real-phone tuning pass.
- **Server is authoritative anti-cheat:** the client submits raw telemetry; the server *recomputes* the entire score and rejects impossible runs (times below 60% of gold, negative counts, telemetry-length mismatch, submit-rate abuse). First Run immutability is enforced server-side.
- **Redis schema** was adapted to Devvit Redis 0.13.7's real command subset (no native SET/LIST) without changing behavior — documented, not hacked.

## Challenges we ran into

- **Instant retry as a hard constraint.** We made <1.0s death→moving a Day-1 acceptance criterion, tier-equal with drift feel. That forced object pooling (nothing is destroyed/reconstructed between runs) and a cached client-side SectorDef so retry never re-fetches. Every animation is subordinate to it — nothing may add >50ms to retry latency.
- **Deterministic forks without free-form generation.** Free-form fork generation was banned as too risky for a hackathon. Instead we hand-tuned DIAMOND fork templates and let the seed pick and parametrize them, guaranteeing identical, finishable tracks across devices.
- **Fair AI rivals with no live simulation.** The Phantom Squadron ghosts are generated once at SectorDef creation from seeded centerline-follow + curvature-modulated speed profiles — they *look* like pilots but cost nothing at runtime and are identical for everyone.

## Accomplishments we're proud of

- A game that is **feature-complete with the full return loop on one screen**: yesterday's podium → today's race → tomorrow's vote.
- **103 tests passing**, type-clean, lint-clean, deterministic build.
- Real drift feel that survived a phone playtest, plus instant retry that actually hits its <1s budget.
- A Result Card share format (the "Wordle move") that turns every finished run into a comment-feed advertisement with a playable ghost code attached.

## What we learned

Scarcity plus comparability is the whole trick. One track a day removes the paradox of choice and makes *everyone's* time mean something. The moment two pilots can argue about which fork is faster and settle it with ghost codes, the game markets itself in its own comment section.

## What's next

Player-shaped sectors beyond the vote, cosmetic ship skins (identical physics — fairness is non-negotiable), and a deeper Weekly Championship. All post-launch; nothing that touches the one-ship, one-track fairness contract.

---

## Prize category fit (state these explicitly on the submission)

| Category | Why Canyon Run fits |
|---|---|
| **Best App with a Hook** ($15,000) | The daily seeded sector + First Run immutability + Nemesis rivalry + streak + countdown tease is the hook — a reason to return every single UTC day. |
| **Best Use of Phaser** ($5,000) | **Phaser** drives zero-drag drift physics, seeded deterministic track rendering, and on-track telemetry ghost replay (three ghost sources, one renderer). |
| **Retention Mechanics** ($3,000) | **Retention Mechanics** are the spine: yesterday's podium → today's race → tomorrow's vote is the full return loop, visible on a single screen, plus streaks, countdown, and Tomorrow Tease. |
| **User Contributions** ($3,000) | **User Contributions** shape the game: the Tomorrow Vote injects the next sector's hazard, shared Result Cards seed the feed, and ghost codes are player-authored challenges other pilots race. |

## Built with

`Devvit Web` · `Phaser 3` · `TypeScript` · `Devvit Redis` · `Vite` · `Hono`

## Demo notes for judges

- The **live Reddit demo post is the submission** — judges evaluate community play on the post itself.
- Open the demo on a **photo-finish ghost race at a fork merge** for the strongest first frame (see `VIDEO_SHOTLIST.md`).
- Everything is in-universe military-academy voice. No external links anywhere. Content rating: Everyone. Sized for a 380px phone viewport.
