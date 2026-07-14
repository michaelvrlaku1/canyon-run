import Phaser from 'phaser';
import type { LeaderboardRow } from '../../../shared/api';
import { sessionAudio } from '../../game/audioHooks';
import { landingCell, markCallsign, truncateWithEllipsis } from './viewModels';
import { COLOR, DIVIDER, HAIRLINE, ROW_H, textStyle } from './theme';

export const LB_COLS = {
  rank: 22,
  pilot: 30,
  pilotEnd: 196,
  route: 222,
  landing: 258,
  time: 304,
  ghost: 326,
} as const;

export type LeaderboardRowContext = {
  innerX: number;
  innerWidth: number;
  isOwn?: boolean;
  onLoadGhost?: (ghostRef: string) => void;
};

function addText(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  x: number,
  y: number,
  value: string,
  color: string,
  weight = 500,
): Phaser.GameObjects.Text {
  const text = scene.add.text(x, y, value, textStyle('row', color, weight)).setOrigin(0, 0.5);
  container.add(text);
  return text;
}

export function renderLeaderboardHeader(
  scene: Phaser.Scene,
  innerX: number,
  y: number,
): Phaser.GameObjects.Container {
  const container = scene.add.container(innerX, y);
  const label = (x: number, value: string, origin = 0): Phaser.GameObjects.Text => {
    const text = scene.add.text(x, 0, value, textStyle('label', COLOR.muted)).setOrigin(origin, 0.5);
    container.add(text);
    return text;
  };
  label(LB_COLS.rank, '#', 1);
  label(LB_COLS.pilot, 'PILOT');
  label(LB_COLS.route, 'ROUTE', 0.5);
  label(LB_COLS.landing, '◆', 0.5);
  label(LB_COLS.time, 'TIME', 1);
  label(LB_COLS.ghost, '👻', 0.5);
  return container;
}

/** One leaderboard row renderer shared by the SectorBoard mini-board and S7. */
export function renderLeaderboardRow(
  scene: Phaser.Scene,
  row: LeaderboardRow,
  y: number,
  context: LeaderboardRowContext,
): Phaser.GameObjects.Container {
  const container = scene.add.container(context.innerX, y);
  const own = context.isOwn === true;
  const rowColor = own ? COLOR.amber : row.isSquadron ? COLOR.muted : COLOR.text;
  const weight = own ? 700 : 500;

  if (own) {
    const background = scene.add.graphics();
    background.fillGradientStyle(
      0x2a2410,
      0x0b1120,
      0x2a2410,
      0x0b1120,
      0.94,
      0.94,
      0.94,
      0.94,
    );
    background.fillRoundedRect(-4, -ROW_H / 2 + 1, context.innerWidth + 8, ROW_H - 2, 6);
    background.fillStyle(0xffb300, 1);
    background.fillRoundedRect(-4, -ROW_H / 2 + 4, 3, ROW_H - 8, 2);
    container.add(background);
  }

  const divider = scene.add.graphics();
  divider.lineStyle(1, DIVIDER.color, DIVIDER.alpha);
  divider.lineBetween(0, ROW_H / 2 - 1, context.innerWidth, ROW_H / 2 - 1);
  container.add(divider);

  addText(scene, container, LB_COLS.rank, 0, String(row.rank), rowColor, weight).setOrigin(1, 0.5);
  const callsign = truncateWithEllipsis(markCallsign(row.callsign ?? '—', row.isSquadron), 15);
  addText(scene, container, LB_COLS.pilot, 0, callsign, rowColor, weight);

  if (row.route) {
    const routeWidth = Math.max(32, row.route.length * 8 + 12);
    const pill = scene.add.graphics();
    pill.fillStyle(0x141d33, 1);
    pill.fillRoundedRect(LB_COLS.route - routeWidth / 2, -8, routeWidth, 16, 6);
    pill.lineStyle(1, HAIRLINE.color, HAIRLINE.alpha);
    pill.strokeRoundedRect(LB_COLS.route - routeWidth / 2, -8, routeWidth, 16, 6);
    container.add(pill);
    addText(scene, container, LB_COLS.route, 0, row.route, rowColor, 600).setOrigin(0.5);
  }

  const landing = landingCell(row.landing);
  if (landing.glyph) {
    addText(scene, container, LB_COLS.landing, 0, landing.glyph, landing.color, 700).setOrigin(0.5);
  }
  addText(
    scene,
    container,
    LB_COLS.time,
    0,
    row.time === undefined ? '—' : `${row.time.toFixed(2)}s`,
    rowColor,
    weight,
  ).setOrigin(1, 0.5);

  if (row.ghostRef) {
    const ghostRef = row.ghostRef;
    const ghost = addText(scene, container, LB_COLS.ghost, 0, '👻', rowColor).setOrigin(0.5);
    if (context.onLoadGhost) {
      ghost.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        sessionAudio.play('uiTap');
        context.onLoadGhost?.(ghostRef);
      });
    }
  }

  if (row.isSquadron && !own) container.setAlpha(0.7);
  return container;
}
