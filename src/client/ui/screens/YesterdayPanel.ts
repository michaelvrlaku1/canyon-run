// src/client/ui/screens/YesterdayPanel.ts — Yesterday podium surface (SPEC §6.2
// "yesterday's podium", §9 layout). Composes into the Sector Board.
//
// ⚠ BUILT ON MOCK DATA. No current server field exposes yesterday's podium:
// DailyResponse.podiumGhostRefs is TODAY's top-3, and /leaderboard only reads
// this.date. Minimal server delta to authorize (flag only — not implemented):
//
//   YESTERDAY_DELTA: add `yesterdayPodium` to DailyResponse in src/shared/api.ts
//   and populate it in GameService.daily() by reading
//   keys.leaderboard(previousDate(date), 'best') top-3, resolving each member's
//   callsign via profile() and best route/landing/time from
//   keys.userDay(member, previousDate(date)). Leaderboard keys already persist
//   14 days (DAY_TTL_SECONDS), so yesterday's data is present. Shape:
//     yesterdayPodium: Array<{ rank; userId; callsign; time; route; landing;
//                              isSquadron?; ghostRef? }>
import Phaser from 'phaser';
import { COLOR, FONT } from './theme';
import type { YesterdayConfig } from './betweenDays';
import { landingIcon, markCallsign } from './viewModels';

/** The one-line server change needed to make this panel live (report only). */
export const YESTERDAY_DELTA =
  'Add DailyResponse.yesterdayPodium (top-3 of keys.leaderboard(previousDate(date),"best")) — populated in GameService.daily(); no client change beyond swapping the mock.';

function mk(scene: Phaser.Scene, x: number, y: number, value: string, size: number, color: string, style = 'normal'): Phaser.GameObjects.Text {
  return scene.add.text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: style, color, letterSpacing: 1 });
}

export function renderYesterdayPanel(scene: Phaser.Scene, config: YesterdayConfig, top: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, top);
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    container.add(o);
    return o;
  };

  add(mk(scene, 14, 0, `SECTOR ${config.sectorCode} PODIUM`, 10, COLOR.muted, 'bold'));
  add(mk(scene, 200, 0, `THE ${config.sectorName} — RETIRED`, 8, COLOR.dim).setOrigin(0, 0));

  config.podium.slice(0, 3).forEach((row, index) => {
    const y = 18 + index * 22;
    const color = row.isSquadron ? COLOR.dim : COLOR.text;
    const medal = ['🥇', '🥈', '🥉'][index] ?? `${row.rank}`;
    add(mk(scene, 14, y, medal, 12, color));
    add(mk(scene, 44, y, markCallsign(row.callsign, row.isSquadron), 12, color));
    add(mk(scene, 250, y, `${row.time.toFixed(2)}s`, 12, color));
    add(mk(scene, 320, y, `${row.route} ${landingIcon(row.landing)}`, 11, color));
  });

  return container;
}
