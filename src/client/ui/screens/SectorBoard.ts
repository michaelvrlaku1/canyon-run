// src/client/ui/screens/SectorBoard.ts — SPEC §9 S2 (home). Phaser scene that
// renders the sector plate, a live UTC countdown, the BEST TIME board with the
// Phantom Squadron interleaved and marked, a nemesis chip, and an IGNITION
// button. Rendered from mock fixtures; every button takes an injected callback.
import Phaser from 'phaser';
import { sessionAudio } from '../../game/audioHooks';
import { COLOR, fitSingleLineFontSize, FONT, SAFE_WIDTH, VIEW } from './theme';
import { renderTomorrowPanel } from './TomorrowPanel';
import { renderYesterdayPanel } from './YesterdayPanel';
import {
  formatCountdown,
  landingIcon,
  markCallsign,
  msUntilNextUtcSector,
  nemesisChip,
  sectorClockState,
  sectorHeader,
  type SectorBoardConfig,
} from './viewModels';

const MAX_ROWS = 5;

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
    const { daily, board, nemesis } = this.config;
    this.cameras.main.setBackgroundColor(COLOR.navy);
    this.input.once('pointerdown', () => sessionAudio.startMusic());
    this.input.keyboard?.once('keydown', () => sessionAudio.startMusic());

    // Sector plate.
    const header = sectorHeader(daily.sectorDef.code, daily.sectorDef.name);
    this.text(14, 20, header, fitSingleLineFontSize(header, 20, SAFE_WIDTH, 15), COLOR.cyan, 'bold');
    this.text(14, 48, `ELEMENTS: ${daily.sectorDef.elements.join(' · ')}`, 9, COLOR.muted);

    // Live countdown to the next UTC sector.
    this.serverOffsetMs = Date.parse(daily.serverTime) - Date.now();
    this.remainingMs = msUntilNextUtcSector(daily.serverTime);
    this.text(14, 74, 'NEXT SECTOR IN', 8, COLOR.muted);
    this.countdownText = this.text(120, 70, formatCountdown(this.remainingMs), 15, COLOR.amber, 'bold');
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

    // Nemesis chip.
    const chip = nemesisChip(nemesis);
    if (chip) {
      this.add.rectangle(190, 104, 352, 22, 0x141d33, 1).setStrokeStyle(1, 0xff4757, 0.5);
      this.text(190, 104, chip, 10, COLOR.red, 'bold').setOrigin(0.5);
    }

    // BEST TIME board — squadron interleaved and visually marked.
    this.text(14, 128, 'BEST TIME', 10, COLOR.muted, 'bold');
    this.add.rectangle(190, 146, 352, 1, 0x00d4ff, 0.3).setOrigin(0.5);
    board.rows.slice(0, MAX_ROWS).forEach((row, index) => {
      const y = 160 + index * 26;
      const own = board.ownRow?.userId === row.userId;
      const color = own ? COLOR.cyan : row.isSquadron ? COLOR.dim : COLOR.text;
      this.text(14, y, String(row.rank).padStart(2, ' '), 12, color);
      const callsign = markCallsign(row.callsign ?? '—', row.isSquadron);
      this.text(44, y, callsign, fitSingleLineFontSize(callsign, 12, 176, 9), color, own ? 'bold' : 'normal');
      this.text(232, y, row.time !== undefined ? `${row.time.toFixed(2)}s` : '—', 12, color);
      this.text(300, y, row.route ?? '', 11, color);
      this.text(344, y, landingIcon(row.landing), 12, color);
    });

    // Between-days layer (SPEC §6/§9): yesterday podium above, tomorrow tease +
    // vote below. Rendered only when provided.
    if (this.config.yesterday) renderYesterdayPanel(this, this.config.yesterday, 296);
    if (this.config.tomorrow) renderTomorrowPanel(this, this.config.tomorrow, 392);

    // Retirement framing (SAUCE §6, copy only) — the Yesterday panel already
    // carries "RETIRED", so only show this when that panel is absent.
    if (!this.config.yesterday) {
      this.text(190, 520, `THE ${daily.sectorDef.name} RETIRES AT 00:00 UTC — FIRST RUNS ARE FOREVER.`, 8, COLOR.muted)
        .setOrigin(0.5)
        .setWordWrapWidth(352);
    }

    // IGNITION (primary, thumb-zone) + optional SHARE.
    this.button(VIEW.W - 15, VIEW.H - 16, 'IGNITION', COLOR.navy, COLOR.cyan, this.config.onIgnition).setOrigin(1, 1);
    if (this.config.onShare) {
      this.button(15, VIEW.H - 16, 'SHARE', COLOR.text, '#1B2740', this.config.onShare).setOrigin(0, 1);
    }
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
      .setPadding(18, 13)
      .setBackgroundColor(bg)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sessionAudio.play('uiTap');
        onClick();
      });
  }
}
