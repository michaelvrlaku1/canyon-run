// src/client/ui/screens/YesterdayPanel.ts — Yesterday podium surface (SPEC §6.2
// "yesterday's podium", §9 layout). Composes into the Sector Board. Bound to the
// live DailyResponse.yesterdayPodium (top-3); empty on a sector's first day.
import Phaser from 'phaser';
import { renderPanel } from './panel';
import { COLOR, textStyle, type TypeStep } from './theme';
import type { YesterdayConfig } from './betweenDays';
import { landingCell, markCallsign, truncateWithEllipsis } from './viewModels';

function mk(scene: Phaser.Scene, x: number, y: number, value: string, step: TypeStep, color: string, weight?: number): Phaser.GameObjects.Text {
  return scene.add.text(x, y, value, textStyle(step, color, weight));
}

export function renderYesterdayPanel(scene: Phaser.Scene, config: YesterdayConfig, top: number): Phaser.GameObjects.Container {
  renderPanel(scene, 14, top, 352, 74);
  const container = scene.add.container(0, top);
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    container.add(o);
    return o;
  };

  const header = config.sectorCode ? `SECTOR ${config.sectorCode} PODIUM` : "YESTERDAY'S PODIUM";
  add(mk(scene, 26, 7, header, 'label', COLOR.muted));
  if (config.sectorName) {
    const retirement = truncateWithEllipsis(`THE ${config.sectorName} — RETIRED`, 25);
    add(mk(scene, 352, 7, retirement, 'meta', COLOR.dim).setOrigin(1, 0));
  }

  if (config.podium.length === 0) {
    add(mk(scene, 26, 34, 'NO FINISHERS LOGGED — BE THE FIRST TODAY.', 'meta', COLOR.dim));
    return container;
  }

  config.podium.slice(0, 3).forEach((row, index) => {
    const y = 27 + index * 16;
    const color = row.isSquadron ? COLOR.dim : COLOR.text;
    const medal = ['🥇', '🥈', '🥉'][index] ?? `${row.rank}`;
    add(mk(scene, 26, y, medal, 'row', color));
    const callsign = truncateWithEllipsis(markCallsign(row.callsign, row.isSquadron), 17);
    add(mk(scene, 54, y, callsign, 'row', color));
    add(mk(scene, 283, y, `${row.time.toFixed(2)}s`, 'row', color, 700).setOrigin(1, 0));
    const landing = landingCell(row.landing);
    add(mk(scene, 352, y, `${row.route} ${landing.glyph}`, 'row', landing.color).setOrigin(1, 0));
  });

  return container;
}
