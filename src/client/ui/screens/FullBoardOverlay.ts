import Phaser from 'phaser';
import type { LeaderboardResponse } from '../../../shared/api';
import { sessionAudio } from '../../game/audioHooks';
import { renderLeaderboardHeader, renderLeaderboardRow } from './LeaderboardGrid';
import { boardEmptyMessage, OverlayState, type BoardTab } from './overlayState';
import { renderActionPanel, renderPanel } from './panel';
import { COLOR, PANEL_PAD, ROW_H, textStyle, VIEW } from './theme';

const PANEL_X = 14;
const PANEL_Y = 38;
const PANEL_W = 352;
const PANEL_H = 524;
const INNER_X = PANEL_X + PANEL_PAD;
const INNER_W = PANEL_W - PANEL_PAD * 2;
const ROW_TOP = 160;
const ROW_BOTTOM = 536;

export type FullBoardData = {
  first: LeaderboardResponse;
  best: LeaderboardResponse;
};

/** S7 board mounted over an existing scene. No scene transition or network work. */
export class FullBoardOverlay {
  private readonly state = new OverlayState();
  private root: Phaser.GameObjects.Container | null = null;
  private rows: Phaser.GameObjects.Container | null = null;
  private rowMaskShape: Phaser.GameObjects.Graphics | null = null;
  private selectedTab: BoardTab = 'first';
  private scrollY = 0;
  private maxScroll = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly data: FullBoardData,
    private readonly initialTab: BoardTab = 'first',
  ) {}

  open(): void {
    if (this.state.isOpen) return;
    this.state.open(this.initialTab);
    this.selectedTab = this.state.tab;
    this.renderRoot();
    this.scene.input.keyboard?.on('keydown-ESC', this.close);
    this.scene.input.on('wheel', this.onWheel);
  }

  private renderRoot(): void {
    this.root = this.scene.add.container(0, 0).setDepth(1000);

    const backdrop = this.scene.add.rectangle(0, 0, VIEW.W, VIEW.H, 0x02050b, 0.82)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', this.close);
    this.root.add(backdrop);

    const panel = renderPanel(this.scene, PANEL_X, PANEL_Y, PANEL_W, PANEL_H, {
      borderColor: 0x00d4ff,
      borderAlpha: 0.38,
      glowColor: 0x00d4ff,
      glowAlpha: 0.08,
    }).setInteractive();
    this.root.add(panel);

    this.root.add(this.scene.add.text(INNER_X, 55, 'FULL BOARD', textStyle('section', COLOR.text)));
    this.root.add(this.scene.add.text(INNER_X, 76, 'DAILY SECTOR RANKINGS', textStyle('meta', COLOR.muted)));

    const closePanel = renderActionPanel(this.scene, 310, 48, 44, 44, this.close);
    this.root.add(closePanel);
    this.root.add(this.scene.add.text(332, 70, '✕', textStyle('section', COLOR.cyan)).setOrigin(0.5));

    this.renderTab('first', INNER_X, 'FIRST RUN');
    this.renderTab('best', 190, 'BEST TIME');
    this.renderRows();
  }

  private readonly close = (): void => {
    if (!this.state.isOpen) return;
    this.state.close();
    this.scene.input.keyboard?.off('keydown-ESC', this.close);
    this.scene.input.off('wheel', this.onWheel);
    this.rowMaskShape?.destroy();
    this.rowMaskShape = null;
    this.root?.destroy(true);
    this.root = null;
    this.rows = null;
  };

  private renderTab(tab: BoardTab, x: number, label: string): void {
    if (!this.root) return;
    const selected = tab === this.selectedTab;
    const panel = renderActionPanel(this.scene, x, 104, 164, 44, () => {
      if (this.selectedTab === tab) return;
      sessionAudio.play('uiTap');
      this.state.selectTab(tab);
      this.selectedTab = this.state.tab;
      this.root?.destroy(true);
      this.root = null;
      this.rowMaskShape?.destroy();
      this.rowMaskShape = null;
      this.renderRoot();
    }, selected ? { borderColor: 0xffb300, borderAlpha: 0.7 } : {});
    this.root.add(panel);
    this.root.add(
      this.scene.add.text(x + 82, 126, label, textStyle('label', selected ? COLOR.amber : COLOR.muted))
        .setOrigin(0.5),
    );
  }

  private renderRows(): void {
    if (!this.root) return;
    const board = this.selectedTab === 'first' ? this.data.first : this.data.best;
    this.root.add(renderLeaderboardHeader(this.scene, INNER_X, ROW_TOP));

    this.rows = this.scene.add.container(0, 0);
    this.root.add(this.rows);
    const empty = boardEmptyMessage(board.rows.length);
    if (empty) {
      this.rows.add(
        this.scene.add.text(190, 238, empty, {
          ...textStyle('section', COLOR.amber),
          align: 'center',
          wordWrap: { width: INNER_W - 24 },
        }).setOrigin(0.5),
      );
    } else {
      board.rows.forEach((row, index) => {
        this.rows?.add(renderLeaderboardRow(this.scene, row, ROW_TOP + 28 + index * ROW_H, {
          innerX: INNER_X,
          innerWidth: INNER_W,
          isOwn: board.ownRow?.userId === row.userId,
        }));
      });
    }

    this.scrollY = 0;
    this.maxScroll = Math.max(0, board.rows.length * ROW_H - (ROW_BOTTOM - ROW_TOP - 28));
    this.rowMaskShape = this.scene.add.graphics().fillStyle(0xffffff).fillRect(
      PANEL_X,
      ROW_TOP + 14,
      PANEL_W,
      ROW_BOTTOM - ROW_TOP - 14,
    );
    this.rows.setMask(this.rowMaskShape.createGeometryMask());
  }

  private readonly onWheel = (
    _pointer: Phaser.Input.Pointer,
    _objects: Phaser.GameObjects.GameObject[],
    _deltaX: number,
    deltaY: number,
  ): void => {
    if (!this.rows || this.maxScroll === 0) return;
    this.scrollY = Phaser.Math.Clamp(this.scrollY + deltaY * 0.35, 0, this.maxScroll);
    this.rows.setY(-this.scrollY);
  };
}
