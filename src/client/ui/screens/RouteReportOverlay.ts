import Phaser from 'phaser';
import type { FullBoardData } from './FullBoardOverlay';
import { OverlayState } from './overlayState';
import { renderActionPanel, renderPanel } from './panel';
import {
  buildRouteReport,
  type CurrentRouteRun,
  type RouteReportLine,
} from './routeReportModel';
import { COLOR, PANEL_PAD, textStyle, VIEW } from './theme';

const PANEL_X = 14;
const PANEL_Y = 38;
const PANEL_W = 352;
const PANEL_H = 524;
const INNER_X = PANEL_X + PANEL_PAD;
const INNER_W = PANEL_W - PANEL_PAD * 2;

/** S6 route intelligence mounted over SectorBoard or Debrief without a refetch. */
export class RouteReportOverlay {
  private readonly state = new OverlayState();
  private root: Phaser.GameObjects.Container | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly boards: FullBoardData,
    private readonly current?: CurrentRouteRun,
  ) {}

  open(): void {
    if (this.state.isOpen) return;
    this.state.open();
    this.render();
    this.scene.input.keyboard?.on('keydown-ESC', this.close);
  }

  private render(): void {
    const model = buildRouteReport(this.boards, this.current);
    this.root = this.scene.add.container(0, 0).setDepth(1000);
    const backdrop = this.scene.add.rectangle(0, 0, VIEW.W, VIEW.H, 0x02050b, 0.82)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', this.close);
    this.root.add(backdrop);

    const panel = renderPanel(this.scene, PANEL_X, PANEL_Y, PANEL_W, PANEL_H, {
      borderColor: 0xffb300,
      borderAlpha: 0.38,
      glowColor: 0xffb300,
      glowAlpha: 0.07,
    }).setInteractive();
    this.root.add(panel);
    this.root.add(this.scene.add.text(INNER_X, 55, 'ROUTE REPORT', textStyle('section', COLOR.text)));
    this.root.add(this.scene.add.text(INNER_X, 76, 'FIELD ROUTE INTELLIGENCE', textStyle('meta', COLOR.muted)));

    const closePanel = renderActionPanel(this.scene, 310, 48, 44, 44, this.close);
    this.root.add(closePanel);
    this.root.add(this.scene.add.text(332, 70, '✕', textStyle('section', COLOR.amber)).setOrigin(0.5));

    if (model.empty) {
      this.root.add(
        this.scene.add.text(
          190,
          282,
          'INSUFFICIENT TELEMETRY — NO ROUTES LOGGED THIS SECTOR',
          {
            ...textStyle('section', COLOR.amber),
            align: 'center',
            wordWrap: { width: INNER_W - 24 },
          },
        ).setOrigin(0.5),
      );
      return;
    }

    this.root.add(
      this.scene.add.text(INNER_X, 108, model.headline, {
        ...textStyle('row', COLOR.cyan, 700),
        wordWrap: { width: INNER_W },
        lineSpacing: 4,
      }),
    );
    this.renderHeader();
    model.lines.forEach((line, index) => this.renderLine(line, 202 + index * 64));
    this.root.add(
      this.scene.add.text(
        190,
        486,
        'FIELD DATA DERIVED FROM TODAY\'S LOGGED BOARD ENTRIES',
        { ...textStyle('meta', COLOR.dim), align: 'center', wordWrap: { width: INNER_W } },
      ).setOrigin(0.5),
    );
  }

  private renderHeader(): void {
    const labels: Array<[number, string]> = [
      [INNER_X, 'ROUTE'],
      [112, 'FIELD'],
      [190, 'FASTEST'],
      [282, 'YOU'],
    ];
    labels.forEach(([x, label]) => {
      this.root?.add(this.scene.add.text(x, 178, label, textStyle('label', COLOR.muted)).setOrigin(x === INNER_X ? 0 : 0.5));
    });
  }

  private renderLine(line: RouteReportLine, y: number): void {
    if (!this.root) return;
    if (line.isOwnLine) {
      const highlight = this.scene.add.graphics();
      highlight.fillGradientStyle(0x2a2410, 0x0b1120, 0x2a2410, 0x0b1120, 0.94, 0.94, 0.94, 0.94);
      highlight.fillRoundedRect(INNER_X - 6, y - 18, INNER_W + 12, 52, 7);
      highlight.fillStyle(0xffb300, 1).fillRoundedRect(INNER_X - 6, y - 14, 3, 44, 2);
      this.root.add(highlight);
    }
    const color = line.isOwnLine ? COLOR.amber : COLOR.text;
    this.root.add(this.scene.add.text(INNER_X, y, line.route, textStyle('section', color)));
    this.root.add(this.scene.add.text(112, y + 2, `${line.fieldPercent}%`, textStyle('row', color, 700)).setOrigin(0.5, 0));
    this.root.add(this.scene.add.text(190, y + 2, line.fastest === null ? '—' : `${line.fastest.toFixed(2)}s`, textStyle('row', color, 700)).setOrigin(0.5, 0));
    this.root.add(this.scene.add.text(282, y + 2, line.ownBest === null ? '—' : `${line.ownBest.toFixed(2)}s`, textStyle('row', color, 700)).setOrigin(0.5, 0));
    if (line.isOwnLine) {
      this.root.add(this.scene.add.text(282, y + 19, '◆ YOUR LINE', textStyle('meta', COLOR.amber, 700)).setOrigin(0.5, 0));
    }
  }

  private readonly close = (): void => {
    if (!this.state.isOpen) return;
    this.state.close();
    this.scene.input.keyboard?.off('keydown-ESC', this.close);
    this.root?.destroy(true);
    this.root = null;
  };
}
