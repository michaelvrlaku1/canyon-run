// src/client/ui/screens/betweenDays.ts — Pure, phaser-free logic for the
// between-days retention layer: the Tomorrow Tease + Vote widget (SPEC §6.4,
// SAUCE §6) and the Yesterday podium. Testable in node.
//
// NOTE: the Tomorrow *Vote widget* binds to the real, typed voteState/votedFor
// from DailyResponse, and the Yesterday podium binds to the live
// DailyResponse.yesterdayPodium. The tease's tomorrow sectorCode +
// confirmedElement have no server source yet and are mock-fed.
import type { YesterdayPodiumEntry } from '../../../shared/api';

// ─── Element display (SPEC §4 library, SAUCE §6 icons) ───────────────────────

export type ElementDisplay = { icon: string; label: string };

const ELEMENT_ICONS: Record<string, string> = {
  GRAVITY_WELL: '🌀',
  CROSSWIND: '🌬',
  DRIFT_ICE: '❄',
  DEBRIS_DRIFT: '☄',
  BLACKOUT: '⚫',
  SQUEEZE_STORM: '🌪',
};

export function elementDisplay(id: string): ElementDisplay {
  return { icon: ELEMENT_ICONS[id] ?? '◆', label: id.replace(/_/g, ' ') };
}

// ─── Configs (phaser-free) ───────────────────────────────────────────────────

export type TomorrowConfig = {
  /** Real seeded code for tomorrow (mock until the server surfaces it). */
  sectorCode: string;
  /** Element already confirmed for tomorrow (mock until surfaced). */
  confirmedElement: string;
  /** Today's vote — this is the live, typed source (DailyResponse.voteState). */
  voteState: Record<string, string>;
  /** userDayState.votedFor — locks the widget when present. */
  votedFor?: string;
  canVote?: boolean;
  statusMessage?: string;
  onVote: (option: string) => void;
};

export type YesterdayConfig = {
  /** Yesterday's sector code/name are not part of DailyResponse; optional so the
   *  panel can render a generic header from the live podium field alone. */
  sectorCode?: string;
  sectorName?: string;
  /** Live from DailyResponse.yesterdayPodium (top-3). */
  podium: YesterdayPodiumEntry[];
};

// ─── Tomorrow Tease (SAUCE §6) ───────────────────────────────────────────────

/** `TOMORROW — SECTOR 4K: ██████████ · CONFIRMED: DRIFT ICE · VOTE DECIDING: ❄ vs ⚫` */
export function tomorrowTease(config: Pick<TomorrowConfig, 'sectorCode' | 'confirmedElement' | 'voteState'>): string {
  if (!config.voteState.optionA || !config.voteState.optionB) {
    return 'TOMORROW — TALLYING…';
  }
  const a = elementDisplay(config.voteState.optionA ?? '');
  const b = elementDisplay(config.voteState.optionB ?? '');
  if (!config.sectorCode || !config.confirmedElement) {
    return `TOMORROW — ██████████ · VOTE DECIDING: ${a.icon} vs ${b.icon}`;
  }
  const confirmed = elementDisplay(config.confirmedElement).label;
  return `TOMORROW — SECTOR ${config.sectorCode}: ██████████ · CONFIRMED: ${confirmed} · VOTE DECIDING: ${a.icon} vs ${b.icon}`;
}

// ─── Tomorrow Vote widget model (SPEC §6.4) ──────────────────────────────────

export type VoteOption = {
  id: string;
  icon: string;
  label: string;
  count: number;
  percent: number;
  selected: boolean;
};

export type VoteWidget = {
  options: VoteOption[];
  /** True once the player has voted — the widget shows the tally, read-only. */
  locked: boolean;
  totalVotes: number;
  tallying: boolean;
};

export function voteWidgetModel(voteState: Record<string, string>, votedFor?: string): VoteWidget {
  const count = (raw: string | undefined): number => {
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  };
  const countA = count(voteState.countA);
  const countB = count(voteState.countB);
  const total = countA + countB;
  const percent = (n: number): number => (total > 0 ? Math.round((n / total) * 100) : 0);
  const option = (id: string, votes: number): VoteOption => {
    const display = elementDisplay(id);
    return { id, icon: display.icon, label: display.label, count: votes, percent: percent(votes), selected: votedFor === id };
  };
  const optionIds = [voteState.optionA, voteState.optionB].filter(
    (id): id is string => typeof id === 'string' && id.length > 0,
  );
  return {
    options: optionIds.map((id, index) => option(id, index === 0 ? countA : countB)),
    locked: Boolean(votedFor),
    totalVotes: total,
    tallying: optionIds.length !== 2,
  };
}
