// src/client/ui/resultCard.ts — The Result Card (SPEC-v2.1-SAUCE §4) and its
// share helper. Pure formatter: given a view-model, produce the EXACT shareable
// string. Enum types come from the shared contract; the caller assembles the
// view-model from /daily + /submit-run + /ghost/export responses.
import type { Landing, Route } from '../../shared/api';

// ─── View-model ────────────────────────────────────────────────────────────

/** The medal line (SPEC §5 near-miss copy). Every result states its distance to
 *  the next tier; a `none`/`dnf` run still earns a line. */
type ResultCardMedalCore =
  | { tier: 'gold'; sectorRecord: true }
  | { tier: 'gold'; sectorRecord?: false; gapSeconds: number; rivalCallsign?: string }
  | { tier: 'silver'; gapSeconds: number }
  | { tier: 'bronze'; gapSeconds: number }
  | { tier: 'none'; gapSeconds: number }
  | { tier: 'dnf'; lostAtPct: number; splitsSurvived: string };

export type ResultCardMedal = ResultCardMedalCore & {
  /** Physical hazard/wall close calls earned during this run. */
  closeCalls?: number;
};

export type ResultCardData = {
  sectorCode: string;
  sectorName: string;
  /** FIRST RUN (sacred board) or BEST (personal best). */
  label: 'FIRST RUN' | 'BEST';
  timeSeconds: number;
  route: Route;
  landing: Landing;
  medal: ResultCardMedal;
  /** Nemesis overtakes today; the rivals line is omitted when this is 0. */
  rivalsDown: number;
  wraithSlayer: boolean;
  /** Ghost Protocol export code; the ghost line is omitted when absent. */
  ghostCode?: string;
};

// ─── Formatting ──────────────────────────────────────────────────────────────

/** SPEC §5: gaps render to 2 decimals. Times share the same precision for a
 *  clean, comment-feed-friendly card. */
const secs = (value: number): string => value.toFixed(2);

const LANDING_TOKEN: Record<Landing, string> = {
  stick: '◆ stuck the landing',
  crash: '✕ hard contact',
  skip: '– fly-by',
};

/** The medal / near-miss line (SPEC §5) — shared by the Result Card and the
 *  Debrief screen so both read verbatim. */
export function formatMedalLine(medal: ResultCardMedal): string {
  let line: string;
  switch (medal.tier) {
    case 'gold':
      line = medal.sectorRecord
        ? '🥇 GOLD — SECTOR RECORD'
        : `🥇 GOLD — ${secs(medal.gapSeconds)}s CLEAR OF ${medal.rivalCallsign ?? 'NOVA-6'}`;
      break;
    case 'silver':
      line = `🥈 SILVER — ${secs(medal.gapSeconds)}s FROM GOLD`;
      break;
    case 'bronze':
      line = `🥉 BRONZE — ${secs(medal.gapSeconds)}s FROM SILVER`;
      break;
    case 'none':
      line = `${secs(medal.gapSeconds)}s FROM BRONZE`;
      break;
    case 'dnf':
      line = `SHIP LOST AT ${medal.lostAtPct}% — ${medal.splitsSurvived}`;
      break;
  }
  return medal.closeCalls && medal.closeCalls > 0
    ? `${line} · CLOSE! ×${medal.closeCalls}`
    : line;
}

/** Build the Result Card string — SPEC §4 exact format, max 5 lines:
 *   1. sector header (always)
 *   2. run line: label, time, route, landing token (always)
 *   3. medal / near-miss line (always)
 *   4. rivals line — only when rivalsDown ≥ 1; " · WRAITH SLAYER" when earned
 *   5. ghost line — only when a ghost code is present
 */
export function buildResultCard(data: ResultCardData): string {
  const lines: string[] = [
    `CANYON RUN — SECTOR ${data.sectorCode}: ${data.sectorName}`,
    `🚀 ${data.label} ${secs(data.timeSeconds)}s · route ${data.route} · ${LANDING_TOKEN[data.landing]}`,
    formatMedalLine(data.medal),
  ];

  if (data.rivalsDown >= 1) {
    lines.push(`☠ ${data.rivalsDown} RIVALS DOWN${data.wraithSlayer ? ' · WRAITH SLAYER' : ''}`);
  }

  if (data.ghostCode) {
    lines.push(`👻 race me: ${data.ghostCode}`);
  }

  return lines.join('\n');
}

// ─── Share helper ────────────────────────────────────────────────────────────

/** Which channel actually delivered the card. */
export type ShareMethod = 'share' | 'clipboard' | 'unavailable';

/** The subset of `navigator` the share helper needs — injectable for testing. */
export type ShareNavigator = {
  share?: (data: { text: string }) => Promise<void>;
  clipboard?: { writeText: (text: string) => Promise<void> };
};

const defaultNavigator = (): ShareNavigator | undefined =>
  typeof navigator === 'undefined' ? undefined : navigator;

/** Share the card via the native share sheet when available, otherwise copy to
 *  the clipboard. Returns which method succeeded (never throws). If the native
 *  share is dismissed or fails, falls back to the clipboard. */
export async function shareResultCard(
  text: string,
  nav: ShareNavigator | undefined = defaultNavigator()
): Promise<ShareMethod> {
  if (nav?.share) {
    try {
      await nav.share({ text });
      return 'share';
    } catch {
      // Dismissed or unsupported payload — fall through to the clipboard.
    }
  }
  if (nav?.clipboard?.writeText) {
    try {
      await nav.clipboard.writeText(text);
      return 'clipboard';
    } catch {
      return 'unavailable';
    }
  }
  return 'unavailable';
}
