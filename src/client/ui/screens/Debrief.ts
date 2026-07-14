// src/client/ui/screens/Debrief.ts — SPEC §9 S5. Phaser scene showing the final
// time with its FIRST RUN|BEST label, the nemesis line, and the medal / near-miss
// copy, plus RETRY (primary) and SHARE. SPEC's EXPORT GHOST and ROUTE REPORT are
// offered as optional secondary actions. Rendered from mock fixtures.
import Phaser from 'phaser';
import { sessionAudio } from '../../game/audioHooks';
import { formatMedalLine } from '../resultCard';
import { COLOR, fitSingleLineFontSize, FONT, SAFE_WIDTH, VIEW } from './theme';
import { nemesisLine, runLabel, sectorClockState, type DebriefConfig } from './viewModels';

export class Debrief extends Phaser.Scene {
  private config!: DebriefConfig;

  constructor() {
    super('Debrief');
  }

  init(config: DebriefConfig): void {
    this.config = config;
  }

  create(): void {
    const { run, medal, nemesis } = this.config;
    this.cameras.main.setBackgroundColor(COLOR.navy);
    this.watchForDayRollover();

    this.text(190, 60, 'DEBRIEF', 12, COLOR.muted, 'bold').setOrigin(0.5);

    // FIRST RUN | BEST label + final time.
    this.text(190, 108, runLabel(run), 16, COLOR.amber, 'bold').setOrigin(0.5);
    this.text(190, 150, `${run.finalTime.toFixed(2)}s`, 44, COLOR.text, 'bold').setOrigin(0.5);
    const landingLine = run.landing === 'stick'
      ? '◆ PERFECT LANDING  −2.50s'
      : run.landing === 'crash'
        ? '✕ HARD CONTACT  +3.00s'
        : '– FLY-BY  ±0.00s';
    this.text(190, 184, landingLine, 11, run.landing === 'crash' ? COLOR.red : COLOR.cyan, 'bold').setOrigin(0.5);

    // Nemesis line, verbatim (SPEC §3.1).
    const line = nemesisLine(nemesis);
    if (line) {
      this.text(190, 208, line, fitSingleLineFontSize(line, 13, SAFE_WIDTH, 10), COLOR.amber, 'bold').setOrigin(0.5);
    }
    if ('rank' in run) {
      this.text(190, 230, `RANK  //  ${run.rank}`, 11, COLOR.cyan, 'bold').setOrigin(0.5);
    }

    // Medal / near-miss (SPEC §5).
    this.add.rectangle(190, 270, SAFE_WIDTH, 52, 0x141d33, 1).setStrokeStyle(1, 0xffb300, 0.4);
    this.text(190, 270, formatMedalLine(medal), 15, COLOR.text, 'bold')
      .setOrigin(0.5)
      .setWordWrapWidth(SAFE_WIDTH - 24)
      .setAlign('center');

    // Secondary actions (SPEC S5): EXPORT GHOST · ROUTE REPORT.
    let sy = 330;
    if (this.config.onExportGhost) {
      this.button(190, sy, '👻 EXPORT GHOST', COLOR.text, '#1B2740', this.config.onExportGhost).setOrigin(0.5);
      sy += 48;
    }
    if (this.config.onRouteReport) {
      this.button(190, sy, 'ROUTE REPORT', COLOR.text, '#1B2740', this.config.onRouteReport).setOrigin(0.5);
      sy += 48;
    }
    if (this.config.onSectorBoard) {
      this.button(190, sy, 'TOMORROW VOTE', COLOR.amber, '#1B2740', this.config.onSectorBoard).setOrigin(0.5);
    }

    // RETRY (primary, thumb-zone bottom-right) + SHARE.
    this.button(VIEW.W - 15, VIEW.H - 16, '↻ RETRY', COLOR.navy, COLOR.cyan, this.config.onRetry).setOrigin(1, 1);
    this.button(15, VIEW.H - 16, 'SHARE', COLOR.text, '#1B2740', this.config.onShare).setOrigin(0, 1);
  }

  private watchForDayRollover(): void {
    const rollover = this.config.rollover;
    if (!rollover) return;
    const serverOffsetMs = Date.parse(rollover.serverTime) - Date.now();
    let handled = false;
    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (handled) return;
        const serverNow = new Date(Date.now() + serverOffsetMs).toISOString();
        if (!sectorClockState(rollover.sectorDate, serverNow).shouldRefetch) return;
        handled = true;
        rollover.onRollover();
      },
    });
  }

  private text(x: number, y: number, value: string, size: number, color: string, style = 'normal'): Phaser.GameObjects.Text {
    return this.add.text(x, y, value, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      fontStyle: style,
      color,
      letterSpacing: 1,
    });
  }

  private button(x: number, y: number, value: string, color: string, bg: string, onClick: () => void): Phaser.GameObjects.Text {
    return this.text(x, y, value, 15, color, 'bold')
      .setPadding(18, 12)
      .setBackgroundColor(bg)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sessionAudio.play('uiTap');
        onClick();
      });
  }
}
