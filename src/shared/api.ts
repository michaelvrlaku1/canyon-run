// src/shared/api.ts — Canonical client/server API contract (SPEC v2 §8).
// Both lanes import request/response shapes from here; neither redeclares them.
//
// The model types below (Landing … Ghost) were moved verbatim out of
// src/server/game/types.ts, which now re-exports them so existing server
// imports keep resolving unchanged.

// ─── Core model types (moved verbatim from server/game/types.ts) ───────────

export type Landing = 'stick' | 'crash' | 'skip';
export type Route = 'L-L' | 'L-R' | 'R-L' | 'R-R';
export type TelemetryPoint = [t: number, x: number, d: number];

export type RunSubmission = {
  telemetry: TelemetryPoint[];
  /** Actual scrape contacts, kept separate so telemetry positions remain truthful. */
  scrapeEvents?: TelemetryPoint[];
  route: Route;
  landing: Landing;
  rawMetrics: {
    rawTime: number;
    gatesHit: number;
    gatesOnChosenRoute: number;
    hullRemaining: number;
    hullMax: number;
    dnf?: boolean;
  };
};

export type RouteDefinition = {
  pathLength: number;
  parTime: number;
  gates: number;
  gatePositions: Array<[x: number, d: number]>;
  halfWidth: number;
  danger: number;
  centerline: Array<[x: number, d: number]>;
};

export type SectorDef = {
  date: string;
  seed: number;
  code: string;
  name: string;
  elements: string[];
  voteOptions: [string, string];
  routes: Record<Route, RouteDefinition>;
  medalTimes: { gold: number; silver: number; bronze: number };
  oneHullSunday: boolean;
  mirrorMonday: boolean;
};

export type Ghost = {
  telemetry: TelemetryPoint[] | string;
  finalTime: number;
  route: Route;
  landing: Landing;
  callsign: string;
  date: string;
};

// ─── Shared error envelope ─────────────────────────────────────────────────
// Every route emits this on 4xx/5xx (auth 401, RunRejected 400, 404, 500).

export type ApiError = { status: 'error'; message: string };

// ─── Derived response fragments ────────────────────────────────────────────

export type Medal = 'gold' | 'silver' | 'bronze' | null;

/** Keys are always the four `Route` values (built from a fixed route list). */
export type RouteReport = {
  distribution: Record<Route, number>;
  fastestByRoute: Record<Route, number | null>;
  topTenDominance: Record<Route, number>;
  ownRoute?: Route;
};

export type Nemesis = {
  id: string;
  callsign: string;
  isSquadron: boolean;
  time: number;
  gap: number;
};

export type Rivalry = {
  bonusGranted: number;
  rivalsDownToday: number;
  phantomBonus: number;
  wraithSlayer: boolean;
};

export type LeaderboardBoard = 'best' | 'first' | 'week';

/** A single leaderboard entry. Human rows and squadron rows share this shape;
 *  fields that only apply to one board (`cai` on week, `isSquadron`/`ghostRef`
 *  on best-time squadron rows) are optional. */
export type LeaderboardRow = {
  rank: number;
  userId: string;
  callsign?: string;
  time?: number;
  cai?: number;
  route?: string;
  landing?: string;
  isSquadron?: boolean;
  ghostRef?: string;
};

// ─── Request bodies / query params ─────────────────────────────────────────

export type VoteRequest = { option: string };
export type RegistryRequest = { callsign: string };
export type GhostClaimRequest = { code: string };
export type LeaderboardQuery = { board?: LeaderboardBoard; route?: Route };

// ─── Endpoint responses (SPEC v2 §8, one per route) ────────────────────────

/** GET /api/daily */
/** A finisher on yesterday's BEST TIME board (top-3), resolved for display. */
export type YesterdayPodiumEntry = {
  rank: number;
  userId: string;
  callsign: string;
  time: number;
  route: string;
  landing: string;
  isSquadron?: boolean;
  ghostRef?: string;
};

export type DailyResponse = {
  date: string;
  serverTime: string;
  sectorDef: SectorDef;
  userDayState: Record<string, string>;
  profile: Record<string, string>;
  voteState: Record<string, string>;
  podiumGhostRefs: Array<{ userId: string; ghostRef: string }>;
  squadron: Array<{
    callsign: string;
    time_ms: number;
    route: Route;
    landing: Landing;
    ghostRef: string;
  }>;
  /** Yesterday's BEST TIME podium (top-3); empty on the sector's first day. */
  yesterdayPodium: YesterdayPodiumEntry[];
};

/** POST /api/submit-run — fully scored run (rawMetrics.dnf falsy). */
export type SubmitRunScored = {
  finalTime: number;
  landing: Landing;
  runScore: number;
  dailyCAI: number;
  isFirstRun: boolean;
  pbImproved: boolean;
  rank: string;
  streak: number;
  firstWaveUnlocked: boolean;
  routeReport: RouteReport;
  medal: Medal;
  nemesis: Nemesis | null;
  rivalry: Rivalry;
};

/** POST /api/submit-run — DNF run: validated but not scored (rawMetrics.dnf true).
 *  Carries none of the scored-only fields (`rank`, `streak`, `rivalry`, …).
 *
 *  `medal` is `string | null` rather than `Medal` here because the server's
 *  DNF path returns `{ ...scored, … }`, and spreading that union widens the
 *  `Medal` literals to `string`. At runtime the value is always `null` for a
 *  DNF. See the contract-mismatch note in the extraction report. */
export type SubmitRunDnf = {
  finalTime: number;
  landing: Landing;
  runScore: number;
  dailyCAI: number;
  isFirstRun: boolean;
  pbImproved: boolean;
  medal: string | null;
};

/** The server emits no discriminant tag; narrow with `'rank' in result` — a
 *  scored run has `rank`, a DNF does not. */
export type SubmitRunResponse = SubmitRunScored | SubmitRunDnf;

/** GET /api/ghost/:code (200; 404 → ApiError). */
export type GhostResponse = Ghost;

/** POST /api/ghost/export */
export type GhostExportResponse = { code: string };

/** POST /api/ghost/claim */
export type GhostClaimResponse = { bonusGranted: boolean };

/** POST /api/vote */
export type VoteResponse = { tally: Record<string, string> };

/** POST /api/registry */
export type RegistryResponse = { registryNumber: number };

/** GET /api/leaderboard */
export type LeaderboardResponse = { rows: LeaderboardRow[]; ownRow: LeaderboardRow | null };
