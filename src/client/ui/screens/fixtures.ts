// src/client/ui/screens/fixtures.ts — Mock data for the core screens, typed
// against the shared contract. No live API: screens render from these, and
// buttons receive injected callbacks. Values echo the SPEC-v2.1-SAUCE canon
// (Phantom Squadron ◇ callsigns, THE WIDOWMAKER, etc.).
import type {
  DailyResponse,
  LeaderboardResponse,
  LeaderboardRow,
  Nemesis,
  RouteDefinition,
  SectorDef,
  SubmitRunResponse,
} from '../../../shared/api';
import type { ResultCardMedal } from '../resultCard';
import type { TomorrowConfig, YesterdayConfig } from './betweenDays';
import type { DebriefConfig, HowToConfig, SectorBoardConfig } from './viewModels';

function routeDef(pathLength: number, parTime: number, gates: number): RouteDefinition {
  return {
    pathLength,
    parTime,
    gates,
    gatePositions: Array.from({ length: gates }, (_, i) => [12, Math.round((pathLength * (i + 1)) / (gates + 1))]),
    halfWidth: 72,
    danger: 2,
    centerline: [
      [0, 0],
      [10, 100],
      [-6, 200],
    ],
  };
}

export const MOCK_SECTOR: SectorDef = {
  date: '2026-07-13',
  seed: 123456,
  code: '7G',
  name: 'THE WIDOWMAKER',
  elements: ['DRIFT_ICE', 'CROSSWIND', 'DEBRIS_DRIFT'],
  voteOptions: ['DRIFT_ICE', 'BLACKOUT'],
  routes: {
    'L-L': routeDef(6100, 32.4, 3),
    'L-R': routeDef(5900, 31.1, 2),
    'R-L': routeDef(6300, 33.0, 3),
    'R-R': routeDef(6000, 31.8, 2),
  },
  medalTimes: { gold: 28.9, silver: 33.7, bronze: 40.1 },
  oneHullSunday: false,
  mirrorMonday: false,
};

export const MOCK_DAILY: DailyResponse = {
  date: '2026-07-13',
  serverTime: '2026-07-13T16:17:47.000Z', // → NEXT SECTOR IN 07:42:13
  sectorDef: MOCK_SECTOR,
  userDayState: {
    firstTime: '31.15',
    firstLanding: 'stick',
    bestTime: '31.10',
    bestRoute: 'L-R',
    bestLanding: 'stick',
    runs: '4',
  },
  profile: { callsign: 'ALFA', cumulativeCAI: '2680', rank: 'Lieutenant', streak: '4', firstWave: 'true' },
  voteState: { optionA: 'DRIFT_ICE', optionB: 'BLACKOUT', countA: '128', countB: '92' },
  podiumGhostRefs: [{ userId: 't2_alfa', ghostRef: 'ghost:pb:t2_alfa' }],
  squadron: [
    { callsign: '◇ HALCYON-R', time_ms: 31_320, route: 'L-R', landing: 'skip', ghostRef: 'ghost:sqdn:2026-07-13:◇ HALCYON-R' },
    { callsign: '◇ WRAITH', time_ms: 28_010, route: 'R-L', landing: 'stick', ghostRef: 'ghost:sqdn:2026-07-13:◇ WRAITH' },
  ],
  yesterdayPodium: [
    { rank: 1, userId: 't2_night', callsign: 'NIGHTJAR', time: 29.02, route: 'L-R', landing: 'stick', ghostRef: 'ghost:pb:t2_night' },
    { rank: 2, userId: 't2_alfa', callsign: 'ALFA', time: 30.55, route: 'L-R', landing: 'skip', ghostRef: 'ghost:pb:t2_alfa' },
    { rank: 3, userId: 't2_vega', callsign: 'VEGA', time: 31.40, route: 'R-R', landing: 'crash', ghostRef: 'ghost:pb:t2_vega' },
  ],
};

// BEST TIME board: humans + squadron interleaved by time (SAUCE §2.4).
const BOARD_ROWS: LeaderboardRow[] = [
  { rank: 1, userId: 'sqdn:WRAITH', callsign: '◇ WRAITH', time: 28.01, route: 'R-L', landing: 'stick', isSquadron: true, ghostRef: 'ghost:sqdn:2026-07-13:◇ WRAITH' },
  { rank: 2, userId: 't2_dust', callsign: 'DUSTRUNNER', time: 30.44, route: 'L-R', landing: 'stick' },
  { rank: 3, userId: 't2_alfa', callsign: 'ALFA', time: 31.10, route: 'L-R', landing: 'stick' },
  { rank: 4, userId: 'sqdn:HALCYON', callsign: '◇ HALCYON-R', time: 31.32, route: 'L-R', landing: 'skip', isSquadron: true, ghostRef: 'ghost:sqdn:2026-07-13:◇ HALCYON-R' },
  { rank: 5, userId: 't2_vega', callsign: 'VEGA', time: 33.87, route: 'R-R', landing: 'crash' },
];

export const MOCK_BEST_BOARD: LeaderboardResponse = {
  rows: BOARD_ROWS,
  ownRow: BOARD_ROWS[2] ?? null, // ALFA
};

const FIRST_ROWS: LeaderboardRow[] = BOARD_ROWS.filter((row) => !row.isSquadron).map(
  (row, index) => ({
    rank: index + 1,
    userId: row.userId,
    callsign: row.callsign ?? '—',
    time: row.time ?? 0,
    route: row.route ?? '',
    landing: row.landing ?? 'skip',
  }),
);

export const MOCK_FIRST_BOARD: LeaderboardResponse = {
  rows: FIRST_ROWS,
  ownRow: FIRST_ROWS.find((row) => row.userId === 't2_alfa') ?? null,
};

// The entity immediately above ALFA on BEST TIME → DUSTRUNNER (human).
export const MOCK_NEMESIS: Nemesis = {
  id: 't2_dust',
  callsign: 'DUSTRUNNER',
  isSquadron: false,
  time: 30.44,
  gap: 0.66,
};

// A squadron nemesis variant (matches the SPEC §3.1 example line exactly).
export const MOCK_SQUADRON_NEMESIS: Nemesis = {
  id: 'sqdn:HALCYON',
  callsign: '◇ HALCYON-R',
  isSquadron: true,
  time: 31.32,
  gap: 0.22,
};

export const MOCK_SUBMIT: SubmitRunResponse = {
  finalTime: 31.10,
  landing: 'stick',
  runScore: 742,
  dailyCAI: 812,
  isFirstRun: false,
  pbImproved: true,
  rank: 'Lieutenant',
  streak: 4,
  firstWaveUnlocked: false,
  routeReport: {
    distribution: { 'L-L': 0.24, 'L-R': 0.41, 'R-L': 0.12, 'R-R': 0.23 },
    fastestByRoute: { 'L-L': 30.9, 'L-R': 28.6, 'R-L': 31.4, 'R-R': 30.1 },
    topTenDominance: { 'L-L': 2, 'L-R': 6, 'R-L': 0, 'R-R': 2 },
    ownRoute: 'L-R',
  },
  medal: 'silver',
  nemesis: MOCK_NEMESIS,
  rivalry: { bonusGranted: 25, rivalsDownToday: 2, phantomBonus: 20, wraithSlayer: false },
};

// Debrief medal view-model (SPEC §5 near-miss copy): silver, 2.20s from gold.
export const MOCK_MEDAL: ResultCardMedal = { tier: 'silver', gapSeconds: 2.2 };

// Tomorrow tease + vote widget. voteState is the real typed source; the
// sectorCode/confirmedElement are mock (no server field yet). Unlocked here
// (no votedFor) so the widget renders selectable options.
export const MOCK_TOMORROW: TomorrowConfig = {
  sectorCode: '4K',
  confirmedElement: 'DRIFT_ICE',
  voteState: MOCK_DAILY.voteState,
  onVote: (): void => {},
};

// Sample yesterday podium (shape matches the live DailyResponse.yesterdayPodium).
export const MOCK_YESTERDAY: YesterdayConfig = {
  sectorCode: '2R',
  sectorName: 'BROKEN TOOTH PASS',
  podium: [
    { rank: 1, userId: 't2_night', callsign: 'NIGHTJAR', time: 29.02, route: 'L-R', landing: 'stick', ghostRef: 'ghost:pb:t2_night' },
    { rank: 2, userId: 't2_alfa', callsign: 'ALFA', time: 30.55, route: 'L-R', landing: 'skip', ghostRef: 'ghost:pb:t2_alfa' },
    { rank: 3, userId: 't2_vega', callsign: 'VEGA', time: 31.40, route: 'R-R', landing: 'crash', ghostRef: 'ghost:pb:t2_vega' },
  ],
};

const noop = (): void => {};

export const sectorBoardFixture = (overrides: Partial<SectorBoardConfig> = {}): SectorBoardConfig => ({
  daily: MOCK_DAILY,
  board: MOCK_FIRST_BOARD,
  nemesis: MOCK_NEMESIS,
  onIgnition: noop,
  onShare: noop,
  tomorrow: MOCK_TOMORROW,
  yesterday: MOCK_YESTERDAY,
  ...overrides,
});

export const tomorrowFixture = (overrides: Partial<TomorrowConfig> = {}): TomorrowConfig => ({
  ...MOCK_TOMORROW,
  ...overrides,
});

export const yesterdayFixture = (overrides: Partial<YesterdayConfig> = {}): YesterdayConfig => ({
  ...MOCK_YESTERDAY,
  ...overrides,
});

export const debriefFixture = (overrides: Partial<DebriefConfig> = {}): DebriefConfig => ({
  run: MOCK_SUBMIT,
  medal: MOCK_MEDAL,
  nemesis: MOCK_SQUADRON_NEMESIS,
  onRetry: noop,
  onShare: noop,
  onExportGhost: noop,
  onRouteReport: noop,
  ...overrides,
});

export const howToFixture = (overrides: Partial<HowToConfig> = {}): HowToConfig => ({
  onDismiss: noop,
  ...overrides,
});
