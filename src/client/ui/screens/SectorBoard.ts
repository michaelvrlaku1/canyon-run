// src/client/ui/screens/SectorBoard.ts — SPEC §9 S2 (home). Elevated board
// surface with the sacred First Run state and a compact BEST TIME preview.
import Phaser from 'phaser';
import { sessionAudio } from '../../game/audioHooks';
import { renderLeaderboardHeader, renderLeaderboardRow } from './LeaderboardGrid';
import { renderPanel } from './panel';
import { COLOR, PANEL_PAD, SAFE_WIDTH, textStyle, type TypeStep, VIEW } from './theme';
import { renderTomorrowPanel } from './TomorrowPanel';
import { renderYesterdayPanel } from './YesterdayPanel';
import {
  firstRunChipState,
  formatCountdown,
  landingCell,
  msUntilNextUtcSector,
  nemesisChip,
  sectorClockState,
  sectorHeader,
  truncateWithEllipsis,
  type SectorBoardConfig,
} from './viewModels';

const PANEL_X = 14;
const PANEL_W = 352;
const INNER_X = PANEL_X + PANEL_PAD;
const INNER_W = PANEL_W - PANEL_PAD * 2;

export class SectorBoard extends Phaser.Scene {
  private config!: SectorBoardConfig;
  private countdownText!: Phaser.GameObjects.Text;
  private remainingMs = 0;
  private serverOffsetMs = 0;
  private rolloverHandled = false;

  constructor() {
    super('SectorBoard');
  }

  init(config: SectorBoardConfig): void {
    this.config = config;
  }

  create(): void {
    const { daily, nemesis } = this.config;
    this.cameras.main.setBackgroundColor(COLOR.navy);
    this.input.once('pointerdown', () => sessionAudio.startMusic());
    this.input.keyboard?.once('keydown', () => sessionAudio.startMusic());

    // Sector hero plate: one calm cyan glow, top-lit depth, no looping motion.
    renderPanel(this, PANEL_X, 12, PANEL_W, 66, { glowColor: 0x00d4ff, glowAlpha: 0.1 });
    const header = truncateWithEllipsis(sectorHeader(daily.sectorDef.code, daily.sectorDef.name), 29);
    this.text(INNER_X, 22, header, 'section', COLOR.cyan);
    this.text(
      INNER_X,
      52,
      `ELEMENTS: ${daily.sectorDef.elements.join(' · ')}`,
      'meta',
      COLOR.muted,
    ).setWordWrapWidth(208);

    // Live, server-aligned countdown. Text updates only; it never flashes.
    this.serverOffsetMs = Date.parse(daily.serverTime) - Date.now();
    this.remainingMs = msUntilNextUtcSector(daily.serverTime);
    this.text(340, 43, 'NEXT SECTOR', 'meta', COLOR.muted).setOrigin(1, 0);
    this.countdownText = this.text(340, 55, formatCountdown(this.remainingMs), 'section', COLOR.amber)
      .setOrigin(1, 0);
    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        const serverNow = new Date(Date.now() + this.serverOffsetMs).toISOString();
        const clock = sectorClockState(daily.date, serverNow);
        this.remainingMs = clock.remainingMs;
        this.countdownText.setText(formatCountdown(this.remainingMs));
        if (clock.shouldRefetch && !this.rolloverHandled) {
          this.rolloverHandled = true;
          this.config.onDayRollover?.();
        }
      },
    });

    const chip = nemesisChip(nemesis);
    if (chip) {
      renderPanel(this, PANEL_X, 84, PANEL_W, 20, { borderColor: 0xff4757, borderAlpha: 0.45 });
      this.text(190, 94, chip, 'label', COLOR.red).setOrigin(0.5);
    }

    this.renderFirstRunChip(daily.userDayState);
    this.renderMiniBoard();

    // Existing between-days surfaces keep their behavior and move only enough
    // to make room for the denser shared mini-board.
    if (this.config.yesterday) renderYesterdayPanel(this, this.config.yesterday, 312);
    if (this.config.tomorrow) renderTomorrowPanel(this, this.config.tomorrow, 406);

    if (!this.config.yesterday) {
      this.text(
        190,
        520,
        `THE ${daily.sectorDef.name} RETIRES AT 00:00 UTC — FIRST RUNS ARE FOREVER.`,
        'meta',
        COLOR.muted,
      ).setOrigin(0.5).setWordWrapWidth(SAFE_WIDTH);
    }

    // Existing thumb-zone positions are unchanged.
    this.button(VIEW.W - 15, VIEW.H - 16, 'IGNITION', COLOR.navy, COLOR.cyan, this.config.onIgnition)
      .setOrigin(1, 1);
    if (this.config.onShare) {
      this.button(15, VIEW.H - 16, 'SHARE', COLOR.text, '#1B2740', this.config.onShare).setOrigin(0, 1);
    }
  }

  private renderFirstRunChip(userDayState: Record<string, string>): void {
    const state = firstRunChipState(userDayState);
    const locked = state.status === 'locked';
    const accent = locked ? COLOR.green : COLOR.amber;
    const accentHex = locked ? 0x4ade80 : 0xffb300;
    renderPanel(this, PANEL_X, 110, PANEL_W, 54, { borderColor: accentHex, borderAlpha: 0.55 });
    this.text(INNER_X, 121, locked ? 'FIRST RUN · LOCKED' : 'FIRST RUN · ONE SHOT', 'section', accent);
    const landing = landingCell(state.landing);
    if (locked) {
      const time = this.text(INNER_X, 145, state.timeText ?? '—', 'meta', accent);
      const landingX = INNER_X + time.width + 7;
      if (landing.glyph) this.text(landingX, 145, landing.glyph, 'meta', landing.color);
      this.text(landingX + (landing.glyph ? 16 : 0), 145, '— IMMUTABLE', 'meta', accent);
    } else {
      this.text(INNER_X, 145, 'NOT YET FLOWN — RECORDED FOREVER', 'meta', accent);
    }
    this.text(340, 123, '⚿', 'section', accent).setOrigin(1, 0);
  }

  private renderMiniBoard(): void {
    const { board } = this.config;
    renderPanel(this, PANEL_X, 171, PANEL_W, 132);
    this.text(INNER_X, 179, 'BEST TIME', 'label', COLOR.muted);

    this.text(354, 179, 'TOP 2 + YOU', 'meta', COLOR.dim).setOrigin(1, 0);
    const fullBoard = this.text(354, 289, 'FULL BOARD ▸', 'label', COLOR.cyan).setOrigin(1, 0);
    if (this.config.onOpenLeaderboards) {
      fullBoard.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        sessionAudio.play('uiTap');
        this.press(fullBoard);
        this.config.onOpenLeaderboards?.();
      });
    }

    renderLeaderboardHeader(this, INNER_X, 202);
    const topRows = board.rows
      .filter((row) => row.userId !== board.ownRow?.userId)
      .slice(0, 2);
    const displayRows = board.ownRow ? [...topRows, board.ownRow] : topRows;
    displayRows.forEach((row, index) => {
      const targetY = 222 + index * 26;
      const rendered = renderLeaderboardRow(this, row, targetY, {
        innerX: INNER_X,
        innerWidth: INNER_W,
        isOwn: board.ownRow?.userId === row.userId,
        ...(this.config.onLoadGhost ? { onLoadGhost: this.config.onLoadGhost } : {}),
      });
      rendered.setAlpha(0).setY(targetY + 8);
      this.tweens.add({
        targets: rendered,
        alpha: row.isSquadron ? 0.7 : 1,
        y: targetY,
        duration: 500,
        delay: index * 50,
        ease: 'Sine.easeOut',
      });
    });

    if (!board.ownRow) {
      this.text(190, 276, '— FLY TODAY\'S SECTOR TO CLAIM YOUR ROW —', 'meta', COLOR.dim)
        .setOrigin(0.5);
    }
  }

  private text(
    x: number,
    y: number,
    value: string,
    step: TypeStep,
    color: string,
    weight?: number,
  ): Phaser.GameObjects.Text {
    return this.add.text(x, y, value, textStyle(step, color, weight));
  }

  private press(target: Phaser.GameObjects.Text): void {
    this.tweens.add({
      targets: target,
      scaleX: 0.96,
      scaleY: 0.96,
      duration: 90,
      yoyo: true,
      ease: 'Sine.easeOut',
    });
  }

  private button(
    x: number,
    y: number,
    value: string,
    color: string,
    bg: string,
    onClick: () => void,
  ): Phaser.GameObjects.Text {
    const button = this.text(x, y, value, 'section', color)
      .setPadding(18, 13)
      .setBackgroundColor(bg)
      .setInteractive({ useHandCursor: true });
    button.on('pointerdown', () => {
      sessionAudio.play('uiTap');
      this.press(button);
      onClick();
    });
    return button;
  }
}
