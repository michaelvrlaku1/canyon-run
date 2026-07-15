// src/client/ui/screens/Debrief.ts — SPEC §9 S5. Phaser scene showing the final
// time with its FIRST RUN|BEST label, the nemesis line, and the medal / near-miss
// copy, plus RETRY (primary) and SHARE. SPEC's EXPORT GHOST and ROUTE REPORT are
// offered as optional secondary actions. Rendered from mock fixtures.
import Phaser from 'phaser';
import { sessionAudio } from '../../game/audioHooks';
import { formatMedalLine } from '../resultCard';
import { FullBoardOverlay } from './FullBoardOverlay';
import { renderActionPanel, renderPanel } from './panel';
import { RouteReportOverlay } from './RouteReportOverlay';
import { COLOR, fitSingleLineFontSize, SAFE_WIDTH, textStyle, type TypeStep } from './theme';
import { nemesisLine, runLabel, sectorClockState, type DebriefConfig } from './viewModels';

export class Debrief extends Phaser.Scene {
  private config!: DebriefConfig;
  private fullBoardOverlay: FullBoardOverlay | null = null;
  private routeReportOverlay: RouteReportOverlay | null = null;

  constructor() {
    super('Debrief');
  }

  init(config: DebriefConfig): void {
    this.config = config;
  }

  create(): void {
    const { run, medal, nemesis } = this.config;
    if (this.config.boards) {
      this.fullBoardOverlay = new FullBoardOverlay(this, this.config.boards, 'best');
      if ('rank' in run) {
        const route = this.config.telemetry?.route;
        if (route === 'L-L' || route === 'L-R' || route === 'R-L' || route === 'R-R') {
          this.routeReportOverlay = new RouteReportOverlay(this, this.config.boards, {
            route,
            time: run.finalTime,
          });
        }
      }
    }
    this.cameras.main.setBackgroundColor(COLOR.navy);
    this.watchForDayRollover();

    renderPanel(this, 14, 10, 352, 34);
    this.text(26, 20, 'DEBRIEF', 'section', COLOR.text);
    this.text(354, 22, `RUN ${this.config.telemetry?.runNumber ?? '—'}`, 'label', COLOR.muted).setOrigin(1, 0);

    renderPanel(this, 14, 52, 352, 164, { glowColor: 0x00d4ff, glowAlpha: 0.1 });
    this.text(190, 63, runLabel(run), 'label', COLOR.amber).setOrigin(0.5);
    this.text(190, 96, `${run.finalTime.toFixed(2)}s`, 'hero', COLOR.cyan).setOrigin(0.5);
    const rawTime = this.config.telemetry?.rawTime ?? run.finalTime;
    const modifier = run.finalTime - rawTime;
    const landingLine = run.landing === 'stick'
      ? '◆ PERFECT LANDING  −2.50s'
      : run.landing === 'crash'
        ? '✕ HARD CONTACT  +3.00s'
        : '– FLY-BY  ±0.00s';
    const landingColor = run.landing === 'crash' ? COLOR.red : run.landing === 'stick' ? COLOR.green : COLOR.muted;
    this.text(190, 137, `${rawTime.toFixed(2)} RAW ${modifier < 0 ? '−' : '+'}${Math.abs(modifier).toFixed(2)} LANDING  ${landingLine[0]}`, 'row', landingColor, 700).setOrigin(0.5);
    const route = this.config.telemetry?.route ?? ('routeReport' in run ? run.routeReport.ownRoute : '—');
    this.text(190, 158, `ROUTE ${route}  ·  ${formatMedalLine(medal)}`, 'section', COLOR.amber).setOrigin(0.5);

    // Nemesis line, verbatim (SPEC §3.1).
    const line = nemesisLine(nemesis);
    if (line) {
      if (this.fullBoardOverlay) {
        renderActionPanel(this, 26, 168, 328, 44, () => {
          sessionAudio.play('uiTap');
          this.openFullBoard();
        }, { borderColor: 0x00d4ff, borderAlpha: 0.38 });
        this.add.text(42, 190, line, {
          ...textStyle('meta', COLOR.text, 700),
          fontSize: `${fitSingleLineFontSize(line, 10, SAFE_WIDTH - 70, 8)}px`,
        }).setOrigin(0, 0.5);
        this.text(342, 190, '▸', 'section', COLOR.cyan).setOrigin(1, 0.5);
      } else {
        this.add.text(190, 190, line, {
          ...textStyle('meta', COLOR.muted, 700),
          fontSize: `${fitSingleLineFontSize(line, 10, SAFE_WIDTH - 24, 8)}px`,
        }).setOrigin(0.5);
      }
    }

    const telemetry = this.config.telemetry;
    this.metricBar(218, 'FUEL · BOOST', telemetry ? `${telemetry.gatesHit}/${telemetry.gatesOnChosenRoute}` : '—', telemetry && telemetry.gatesOnChosenRoute > 0 ? telemetry.gatesHit / telemetry.gatesOnChosenRoute : 0, COLOR.cyan, 100);
    const medalGap = 'gapSeconds' in medal ? medal.gapSeconds : 0;
    const par = 'routeReport' in run ? Math.max(run.finalTime, run.finalTime + medalGap) : run.finalTime;
    this.metricBar(266, 'TIME vs PAR', `${run.finalTime.toFixed(2)}s`, Math.min(1, par / Math.max(run.finalTime, 0.01)) * 0.92, COLOR.amber, 180);
    this.metricBar(314, 'HULL', telemetry ? `${telemetry.hullRemaining}/${telemetry.hullMax}` : '—', telemetry && telemetry.hullMax > 0 ? telemetry.hullRemaining / telemetry.hullMax : 0, COLOR.green, 260);

    renderPanel(this, 14, 354, 352, 58);
    this.text(190, 365, `+${run.runScore} SCORE  →  +${run.dailyCAI} CAI`, 'section', COLOR.text).setOrigin(0.5);
    this.text(190, 391, 'LANDING + STREAK INCLUDED', 'meta', COLOR.muted).setOrigin(0.5);

    this.panelButton(
      14,
      424,
      171,
      58,
      this.config.onExportGhost ? 'EXPORT GHOST' : 'SHARE',
      COLOR.amber,
      this.config.onExportGhost ?? this.config.onShare,
      false,
      this.config.onExportGhost ? 'Share your run as a code others can race' : undefined,
    );
    this.panelButton(195, 424, 171, 58, '↻ RETRY', COLOR.cyan, this.config.onRetry, true);
    const routeAction = this.routeReportOverlay
      ? () => this.routeReportOverlay?.open()
      : this.config.onRouteReport;
    if (routeAction) this.panelButton(14, 488, 171, 44, 'ROUTE REPORT ▸', COLOR.text, routeAction);
    if (this.fullBoardOverlay) {
      this.panelButton(195, 488, 171, 44, 'FULL BOARD ▸', COLOR.cyan, () => this.openFullBoard());
    }
    this.panelButton(14, 538, 352, 44, 'SHARE RESULT', COLOR.muted, this.config.onShare);
  }

  private openFullBoard(): void {
    this.fullBoardOverlay?.open();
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

  private text(x: number, y: number, value: string, step: TypeStep, color: string, weight?: number): Phaser.GameObjects.Text {
    return this.add.text(x, y, value, textStyle(step, color, weight));
  }

  private metricBar(y: number, label: string, value: string, ratio: number, color: string, delay: number): void {
    this.text(26, y, label, 'label', COLOR.muted);
    this.text(354, y, value, 'row', color, 700).setOrigin(1, 0);
    const track = this.add.graphics();
    track.fillStyle(0x141d33, 1).fillRoundedRect(26, y + 20, 328, 10, 5);
    const fill = this.add.graphics();
    const colorNumber = Phaser.Display.Color.HexStringToColor(color).color;
    fill.fillStyle(colorNumber, 0.75);
    fill.fillRoundedRect(26, y + 20, 328 * Math.max(0.02, Math.min(1, ratio)), 10, 5);
    fill.setAlpha(0);
    this.tweens.add({ targets: fill, alpha: 1, duration: 380, delay, ease: 'Sine.easeOut' });
  }

  private panelButton(
    x: number,
    y: number,
    width: number,
    height: number,
    value: string,
    color: string,
    onClick: () => void,
    primary = false,
    subtitle?: string,
  ): void {
    const panel = renderActionPanel(
      this,
      x,
      y,
      width,
      height,
      () => {
        sessionAudio.play('uiTap');
        onClick();
      },
      primary ? { borderColor: 0x00d4ff, borderAlpha: 0.5, glowColor: 0x00d4ff, glowAlpha: 0.05 } : {},
    );
    if (primary) panel.fillStyle(0x00d4ff, 0.08).fillRoundedRect(x + 1, y + 1, width - 2, height - 2, 11);
    this.text(x + width / 2, y + (subtitle ? 16 : height / 2), value, 'section', color).setOrigin(0.5);
    if (subtitle) {
      this.add.text(x + width / 2, y + 31, subtitle, {
        ...textStyle('meta', COLOR.muted),
        align: 'center',
        wordWrap: { width: width - 18 },
      }).setOrigin(0.5, 0);
    }
  }
}
