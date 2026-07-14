# Canyon Run: Daily Sectors

A **daily seeded drift time-trial** embedded in a Reddit post. One canyon a day, the same
for every pilot — carve the fastest line through **route forks** (safe-long vs.
dangerous-short branches that re-merge), dodge seeded hazards, hit boost gates, and stick
the landing. Then race the past: **asynchronous rivalry** against a squadron of AI ghosts,
your personal best, and a nemesis pulled from yesterday's board.

Built for Reddit's **"Games with a Hook"** hackathon.

## The hook

Every day at 00:00 UTC a new sector unlocks — deterministically generated from the date,
so every player races the *identical* track. Your first run of the day is immortalized on
the **FIRST RUN** board and can never be beaten by a warm-up; **BEST TIME** and **WEEKLY**
boards reward the grind. Ghost replays let you race alongside other pilots' recorded runs,
a shareable **Result Card** turns each run into a Wordle-style flex, and a **Tomorrow Vote**
lets the community shape the next day's sector. Come back tomorrow — the canyon changed.

## Stack

- **[Devvit Web](https://developers.reddit.com/)** — runs the game inside a Reddit post
- **[Phaser 3](https://phaser.io/)** — 2D engine; zero-drag drift physics, seeded
  deterministic tracks, telemetry-driven ghost replay
- **Devvit Redis** — daily sectors, leaderboards, ghosts, votes, registry
- **TypeScript** — end to end, with a shared client/server contract in `src/shared/`

No external services — everything runs on Reddit's developer platform.

## Run it

```bash
npm install
npm run dev        # devvit playtest — wait for "✓ Playtest ready" + a URL
```

Open the printed URL on a device logged into the same Reddit account connected to Devvit.
`npm run dev` live-reloads on save. (Node 22.2.0+.)

## Other commands

| Command | What it does |
| --- | --- |
| `npm run type-check` | `tsc --build` — strict type check |
| `npm run lint` | ESLint over `src/**` |
| `npm run test` | Server + client test suites (`node --test`) |
| `npm run build` | Vite production build |
| `npm run deploy` | Type-check, lint, then upload to Devvit |
| `npm run launch` | Deploy and publish for review |

## Layout

```
src/
  client/   Phaser scenes, drift physics, UI screens, ghost replay
  server/   Devvit endpoints, Redis wiring, daily-seed + anti-cheat logic
  shared/   the client/server contract — constants, api types, name tables
```

## Design north stars

**Feel > content > graphics.** Instant retry is sacred (<1s, one tap). Every hazard and
powerup is *seeded* — identical spot and timing for every pilot on the day's seed, never
random. Fair by construction; fast by reflex.
