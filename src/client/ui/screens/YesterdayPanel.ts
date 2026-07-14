// src/client/ui/screens/YesterdayPanel.ts — Yesterday podium surface (SPEC §6.2
// "yesterday's podium", §9 layout). Composes into the Sector Board. Bound to the
// live DailyResponse.yesterdayPodium (top-3); empty on a sector's first day.
import Phaser from 'phaser';
import { COLOR, fitSingleLineFontSize, FONT } from './theme';
import type { YesterdayConfig } from './betweenDays';
import { landingIcon, markCallsign } from './viewModels';

function mk(scene: Phaser.Scene, x: number, y: number, value: string, size: number, color: string, style = 'normal'): Phaser.GameObjects.Text {
  return scene.add.text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: style, color, letterSpacing: 1 });
}

export function renderYesterdayPanel(scene: Phaser.Scene, config: YesterdayConfig, top: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, top);
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    container.add(o);
    return o;
  };

  const header = config.sectorCode ? `SECTOR ${config.sectorCode} PODIUM` : "YESTERDAY'S PODIUM";
  add(mk(scene, 14, 0, header, 10, COLOR.muted, 'bold'));
  if (config.sectorName) {
    const retirement = `THE ${config.sectorName} — RETIRED`;
    add(mk(scene, 200, 0, retirement, fitSingleLineFontSize(retirement, 8, 166, 7), COLOR.dim).setOrigin(0, 0));
  }

  if (config.podium.length === 0) {
    add(mk(scene, 14, 20, 'NO FINISHERS LOGGED — BE THE FIRST TODAY.', 9, COLOR.dim));
    return container;
  }

  config.podium.slice(0, 3).forEach((row, index) => {
    const y = 18 + index * 22;
    const color = row.isSquadron ? COLOR.dim : COLOR.text;
    const medal = ['🥇', '🥈', '🥉'][index] ?? `${row.rank}`;
    add(mk(scene, 14, y, medal, 12, color));
    const callsign = markCallsign(row.callsign, row.isSquadron);
    add(mk(scene, 44, y, callsign, fitSingleLineFontSize(callsign, 12, 190, 9), color));
    add(mk(scene, 250, y, `${row.time.toFixed(2)}s`, 12, color));
    add(mk(scene, 320, y, `${row.route} ${landingIcon(row.landing)}`, 11, color));
  });

  return container;
}
