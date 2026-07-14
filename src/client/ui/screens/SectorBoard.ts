// src/client/ui/screens/SectorBoard.ts — SPEC §9 S2 (home). The daily hook is
// the immutable FIRST RUN, supported by yesterday → today → tomorrow retention.
import Phaser from 'phaser';
import { sessionAudio } from '../../game/audioHooks';
import { renderLeaderboardHeader, renderLeaderboardRow } from './LeaderboardGrid';
import { renderDashedPanel, renderPanel } from './panel';
import { COLOR, PANEL_PAD, SAFE_WIDTH, textStyle, type TypeStep } from './theme';
import { renderTomorrowPanel } from './TomorrowPanel';
import { renderYesterdayPanel } from './YesterdayPanel';
import {
  firstRunChipState,
  formatCountdown,
  landingCell,
  msUntilNextUtcSector,
  nemesisChip,
  sectorClockState,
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
  private ghostStatusText!: Phaser.GameObjects.Text;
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
    const { daily, nemesis: nemesisData } = this.config;
    this.cameras.main.setBackgroundColor(COLOR.navy);
    this.input.once('pointerdown', () => sessionAudio.startMusic());
    this.input.keyboard?.once('keydown', () => sessionAudio.startMusic());

    // Cyan radial approximation sits under a top-lit rounded sector plate.
    renderPanel(this, PANEL_X, 10, PANEL_W, 72, { glowColor: 0x00d4ff, glowAlpha: 0.11 });
    this.text(INNER_X, 17, `SECTOR ${daily.sectorDef.code}`, 'label', COLOR.muted);
    const sectorName = this.text(
      INNER_X,
      26,
      truncateWithEllipsis(daily.sectorDef.name, 22),
      'hero',
      COLOR.cyan,
    );
    sectorName.setScale(Math.min(0.72, 205 / Math.max(1, sectorName.width)));
    this.text(
      INNER_X,
      65,
      daily.sectorDef.elements.map((element) => element.replace(/_/g, ' ')).join(' · '),
      'meta',
      COLOR.dim,
    ).setWordWrapWidth(205);

    this.serverOffsetMs = Date.parse(daily.serverTime) - Date.now();
    this.remainingMs = msUntilNextUtcSector(daily.serverTime);
    this.text(352, 18, 'NEXT SECTOR', 'meta', COLOR.muted).setOrigin(1, 0);
    this.countdownText = this.text(352, 31, formatCountdown(this.remainingMs), 'section', COLOR.amber)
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

    this.renderPilotStatus();
    const nemesis = nemesisChip(nemesisData);
    if (nemesis) this.text(190, 120, nemesis, 'meta', COLOR.red).setOrigin(0.5);
    this.renderFirstRunChip(daily.userDayState);
    this.renderIgnition();
    this.renderSecondaryActions();
    this.renderGhostCodeLoader();
    this.renderMiniBoard();

    // Prize-category features remain functional below the wireframe's primary flow.
    if (this.config.yesterday) renderYesterdayPanel(this, this.config.yesterday, 430);
    if (this.config.tomorrow) renderTomorrowPanel(this, this.config.tomorrow, 502);

    if (!this.config.yesterday) {
      this.text(
        190,
        474,
        `THE ${daily.sectorDef.name} RETIRES AT 00:00 UTC — FIRST RUNS ARE FOREVER.`,
        'meta',
        COLOR.muted,
      ).setOrigin(0.5).setWordWrapWidth(SAFE_WIDTH);
    }

  }

  private renderPilotStatus(): void {
    const { profile } = this.config.daily;
    renderPanel(this, PANEL_X, 87, 171, 38);
    renderPanel(this, 195, 87, 171, 38);
    this.text(INNER_X, 93, 'RANK', 'meta', COLOR.muted);
    this.text(INNER_X, 105, profile.rank?.toUpperCase() ?? 'CADET', 'row', COLOR.text, 700);
    this.text(183, 106, `${profile.cumulativeCAI ?? '0'} CAI`, 'meta', COLOR.cyan).setOrigin(1, 0);
    this.text(207, 93, 'STREAK', 'meta', COLOR.muted);
    this.text(207, 105, `▲ ${profile.streak ?? '0'} DAYS`, 'row', COLOR.amber, 700);
    this.text(354, 106, '+20% MULT', 'meta', COLOR.green).setOrigin(1, 0);
  }

  private renderFirstRunChip(userDayState: Record<string, string>): void {
    const state = firstRunChipState(userDayState);
    const locked = state.status === 'locked';
    const accent = locked ? COLOR.green : COLOR.amber;
    const accentHex = locked ? 0x4ade80 : 0xffb300;
    renderPanel(this, PANEL_X, 130, PANEL_W, 62, {
      borderColor: accentHex,
      borderAlpha: 0.42,
      glowColor: accentHex,
      glowAlpha: 0.12,
    });
    this.text(INNER_X, 137, 'FIRST RUN · ONE SHOT', 'label', COLOR.muted);
    this.text(INNER_X, 151, locked ? 'LOCKED' : 'NOT YET FLOWN', 'section', accent);
    const landing = landingCell(state.landing);
    if (locked) {
      const time = this.text(INNER_X, 173, state.timeText ?? '—', 'row', accent, 700);
      const landingX = INNER_X + time.width + 8;
      if (landing.glyph) this.text(landingX, 173, landing.glyph, 'row', landing.color, 700);
      this.text(landingX + (landing.glyph ? 18 : 0), 173, 'IMMUTABLE', 'meta', COLOR.muted);
    } else {
      this.text(INNER_X, 174, 'YOUR FIRST FINISH IS RECORDED FOREVER', 'meta', COLOR.muted);
    }
    this.text(341, 150, '🔒', 'section', accent).setOrigin(1, 0);
  }

  private renderMiniBoard(): void {
    const { board } = this.config;
    renderPanel(this, PANEL_X, 326, PANEL_W, 100);
    this.text(INNER_X, 332, 'FIRST RUN LEADERS', 'label', COLOR.amber);
    this.text(352, 332, 'TOP 2 + YOU', 'meta', COLOR.dim).setOrigin(1, 0);

    renderLeaderboardHeader(this, INNER_X, 350);
    const topRows = board.rows
      .filter((row) => row.userId !== board.ownRow?.userId && !row.isSquadron)
      .slice(0, 2);
    const displayRows = board.ownRow ? [...topRows, board.ownRow] : topRows;
    displayRows.forEach((row, index) => {
      const targetY = 368 + index * 22;
      const rendered = renderLeaderboardRow(this, row, targetY, {
        innerX: INNER_X,
        innerWidth: INNER_W,
        isOwn: board.ownRow?.userId === row.userId,
        ...(this.config.onLoadGhost ? { onLoadGhost: this.config.onLoadGhost } : {}),
      });
      rendered.setAlpha(0).setY(targetY + 8);
      this.tweens.add({
        targets: rendered,
        alpha: 1,
        y: targetY,
        duration: 500,
        delay: index * 50,
        ease: 'Sine.easeOut',
      });
    });
    if (!board.ownRow) {
      this.text(190, 402, '— FLY TODAY\'S SECTOR TO CLAIM YOUR ROW —', 'meta', COLOR.dim)
        .setOrigin(0.5);
    }

    const fullBoard = this.text(352, 412, 'FULL BOARD ▸', 'label', COLOR.cyan).setOrigin(1, 0);
    if (this.config.onOpenLeaderboards) {
      fullBoard.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        sessionAudio.play('uiTap');
        this.press(fullBoard);
        this.config.onOpenLeaderboards?.();
      });
    }
  }

  private renderGhostCodeLoader(): void {
    renderDashedPanel(this, PANEL_X, 284, PANEL_W, 36);
    this.text(INNER_X, 290, 'GHOST CODE', 'label', COLOR.muted);
    this.ghostStatusText = this.text(INNER_X, 304, 'PASTE A RIVAL\'S CODE', 'meta', COLOR.text);
    const load = this.text(352, 297, 'LOAD ▸', 'label', COLOR.cyan).setOrigin(1, 0);
    const zone = this.add.zone(190, 302, PANEL_W, 36).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => {
      sessionAudio.play('uiTap');
      this.press(load);
      void this.promptForGhostCode();
    });
  }

  private async promptForGhostCode(): Promise<void> {
    const code = globalThis.prompt?.('Paste a Canyon Run ghost code')?.trim();
    if (!code) return;
    if (!this.config.onLoadGhostCode) {
      this.ghostStatusText.setText('GHOST LOADER OFFLINE');
      return;
    }
    this.ghostStatusText.setText('LOADING GHOST…').setColor(COLOR.amber);
    try {
      const message = await this.config.onLoadGhostCode(code);
      if (message) this.ghostStatusText.setText(message).setColor(COLOR.red);
    } catch {
      this.ghostStatusText.setText('GHOST UPLINK LOST — RETRY').setColor(COLOR.red);
    }
  }

  private renderIgnition(): void {
    const panel = renderPanel(this, PANEL_X, 198, PANEL_W, 46, {
      borderColor: 0x00d4ff,
      borderAlpha: 0.52,
      glowColor: 0x00d4ff,
      glowAlpha: 0.055,
    });
    panel.fillStyle(0x00d4ff, 0.08);
    panel.fillRoundedRect(PANEL_X + 1, 199, PANEL_W - 2, 44, 11);
    const label = this.text(190, 221, '▶  IGNITION', 'section', COLOR.cyan).setOrigin(0.5);
    this.add.zone(190, 221, PANEL_W, 46)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sessionAudio.play('uiTap');
        this.press(label);
        this.config.onIgnition();
      });
  }

  private renderSecondaryActions(): void {
    renderPanel(this, PANEL_X, 250, 171, 28);
    renderPanel(this, 195, 250, 171, 28);
    const leaders = this.text(99, 264, 'LEADERBOARDS', 'label', COLOR.text).setOrigin(0.5);
    if (this.config.onOpenLeaderboards) {
      this.add.zone(99, 264, 171, 28).setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        sessionAudio.play('uiTap');
        this.config.onOpenLeaderboards?.();
      });
    }
    const secondary = this.config.onShare ? 'SHARE RUN' : 'ROUTE REPORT';
    const action = this.text(280, 264, secondary, 'label', COLOR.muted).setOrigin(0.5);
    if (this.config.onShare) {
      this.add.zone(280, 264, 171, 28).setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        sessionAudio.play('uiTap');
        this.press(action);
        this.config.onShare?.();
      });
    }
    leaders.setAlpha(this.config.onOpenLeaderboards ? 1 : 0.65);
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
}
