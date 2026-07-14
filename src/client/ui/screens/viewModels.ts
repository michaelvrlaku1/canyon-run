// src/client/ui/screens/viewModels.ts — Pure, phaser-free display logic for the
// core screens. Kept separate from the Phaser render code so it can be unit
// tested in node. Everything is typed against the shared contract.
import type {
  DailyResponse,
  Landing,
  LeaderboardResponse,
  Nemesis,
  SubmitRunResponse,
} from '../../../shared/api';
import type { ResultCardMedal } from '../resultCard';
import type { TomorrowConfig, YesterdayConfig } from './betweenDays';

// ─── Screen configs (phaser-free so fixtures + tests can build them) ─────────

/** Sector Board (SPEC §9 S2). Buttons take injected callbacks — no live wiring.
 *  The between-days panels are optional and render in the §9 layout when set. */
export type SectorBoardConfig = {
  daily: DailyResponse;
  board: LeaderboardResponse;
  nemesis: Nemesis | null;
  onIgnition: () => void;
  onDayRollover?: () => void;
  onShare?: () => void;
  tomorrow?: TomorrowConfig;
  yesterday?: YesterdayConfig;
};

/** Debrief (SPEC §9 S5). RETRY is primary; SHARE + SPEC's EXPORT GHOST / ROUTE
 *  REPORT are optional secondary actions. */
export type DebriefConfig = {
  run: SubmitRunResponse;
  medal: ResultCardMedal;
  nemesis: Nemesis | null;
  onRetry: () => void;
  onShare: () => void;
  onExportGhost?: () => void;
  onRouteReport?: () => void;
  onSectorBoard?: () => void;
  rollover?: {
    sectorDate: string;
    serverTime: string;
    onRollover: () => void;
  };
};

/** First-run control-hint overlay (SPEC §9 S3 control hints). */
export type HowToConfig = { onDismiss?: () => void };

// ─── Countdown (SPEC-v2.1-SAUCE §6 · SPEC §9 S2) ─────────────────────────────

/** Milliseconds from an ISO server time to the next 00:00 UTC sector rollover. */
export function msUntilNextUtcSector(fromISO: string): number {
  const from = Date.parse(fromISO);
  const d = new Date(from);
  const nextMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
  return nextMidnight - from;
}

/** Format a duration as HH:MM:SS, e.g. `NEXT SECTOR IN 07:42:13`. */
export function formatCountdown(ms: number): string {
  const total = Math.floor(Math.max(0, ms) / 1000);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

export type SectorClockState = {
  remainingMs: number;
  rolledOver: boolean;
  shouldRefetch: boolean;
};

/** Server-aligned countdown state; crossing into a newer UTC date invalidates the day. */
export function sectorClockState(sectorDate: string, serverNowISO: string): SectorClockState {
  const currentDate = serverNowISO.slice(0, 10);
  const rolledOver = currentDate > sectorDate;
  return {
    remainingMs: msUntilNextUtcSector(serverNowISO),
    rolledOver,
    shouldRefetch: rolledOver,
  };
}

// ─── Landing glyphs (SPEC §5.1) ──────────────────────────────────────────────

const LANDING_ICON: Record<Landing, string> = { stick: '◆', crash: '✕', skip: '–' };

/** Leaderboard landing icon; blank for an unknown/missing value. */
export function landingIcon(landing: string | undefined): string {
  return landing && landing in LANDING_ICON ? LANDING_ICON[landing as Landing] : '';
}

// ─── Nemesis (SPEC §3.1) ─────────────────────────────────────────────────────

/** Squadron callsigns arrive as "◇ HALCYON-R"; the ◇ renders as a trailing tag. */
function squadronName(callsign: string): string {
  return callsign.replace(/^◇\s*/, '');
}

/** Marked callsign for a leaderboard/nemesis entity: `HALCYON-R ◇` for squadron. */
export function markCallsign(callsign: string, isSquadron: boolean | undefined): string {
  return isSquadron ? `${squadronName(callsign)} ◇` : callsign;
}

/** Debrief nemesis line, verbatim: `▲ 0.22s BEHIND: HALCYON-R ◇`. Null when the
 *  player leads the board (no entity above). */
export function nemesisLine(nemesis: Nemesis | null): string | null {
  if (!nemesis) return null;
  return `▲ ${nemesis.gap.toFixed(2)}s BEHIND: ${markCallsign(nemesis.callsign, nemesis.isSquadron)}`;
}

/** Sector Board nemesis chip with live gap: `NEMESIS HALCYON-R ◇ · ▲0.22s`. */
export function nemesisChip(nemesis: Nemesis | null): string | null {
  if (!nemesis) return null;
  return `NEMESIS ${markCallsign(nemesis.callsign, nemesis.isSquadron)} · ▲${nemesis.gap.toFixed(2)}s`;
}

// ─── Run label (SPEC §6.1 · SAUCE §4) ────────────────────────────────────────

/** FIRST RUN (the sacred board) when this is the day's first attempt, else BEST. */
export function runLabel(run: Pick<SubmitRunResponse, 'isFirstRun'>): 'FIRST RUN' | 'BEST' {
  return run.isFirstRun ? 'FIRST RUN' : 'BEST';
}

/** Sector header text: `SECTOR 7G: THE WIDOWMAKER`. */
export function sectorHeader(code: string, name: string): string {
  return `SECTOR ${code}: ${name}`;
}
