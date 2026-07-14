// src/client/ui/screens/TomorrowPanel.ts — SAUCE §6 Tomorrow Tease + SPEC §6.4
// Tomorrow Vote widget. Composes into the Sector Board at a given top offset.
// The vote options come from the typed voteState; onVote is injected. Once the
// player has voted the widget locks and shows the live tally.
import Phaser from 'phaser';
import { sessionAudio } from '../../game/audioHooks';
import { renderPanel } from './panel';
import { COLOR, textStyle, type TypeStep } from './theme';
import { tomorrowTease, voteWidgetModel, type TomorrowConfig } from './betweenDays';

function mk(scene: Phaser.Scene, x: number, y: number, value: string, step: TypeStep, color: string, weight?: number): Phaser.GameObjects.Text {
  return scene.add.text(x, y, value, textStyle(step, color, weight));
}

export function renderTomorrowPanel(scene: Phaser.Scene, config: TomorrowConfig, top: number): Phaser.GameObjects.Container {
  renderPanel(scene, 14, top, 352, 94);
  const container = scene.add.container(0, top);
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    container.add(o);
    return o;
  };

  add(mk(scene, 26, 7, tomorrowTease(config), 'meta', COLOR.muted).setWordWrapWidth(328));

  const widget = voteWidgetModel(config.voteState, config.votedFor);
  if (widget.tallying) {
    add(mk(scene, 26, 48, 'VOTE TELEMETRY TALLYING…', 'label', COLOR.amber));
    return container;
  }
  add(
    mk(
      scene,
      26,
      29,
      config.statusMessage ??
        (widget.locked
          ? `TOMORROW VOTE — LOCKED (${widget.totalVotes} CAST)`
          : config.canVote
            ? 'TOMORROW VOTE — TAP TO DECIDE'
            : 'COMPLETE A RUN TO UNLOCK VOTE'),
      'label',
      widget.locked || !config.canVote ? COLOR.muted : COLOR.amber,
      700,
    )
  );

  widget.options.forEach((option, index) => {
    const y = 49 + index * 22;
    const label = `${option.icon} ${option.label}`;

    if (widget.locked) {
      // Read-only tally: selected pick highlighted, percentage bar.
      const color = option.selected ? COLOR.cyan : COLOR.text;
      add(mk(scene, 26, y, label, 'row', color, option.selected ? 700 : 500));
      const bars = scene.add.graphics();
      bars.fillStyle(0x1b2740, 1).fillRoundedRect(190, y + 5, 140, 5, 3);
      bars.fillStyle(option.selected ? 0x00d4ff : 0x7e93b8, 1)
        .fillRoundedRect(190, y + 5, Math.max(2, 1.4 * option.percent), 5, 3);
      add(bars);
      add(mk(scene, 352, y, `${option.percent}%`, 'row', color).setOrigin(1, 0));
    } else if (config.canVote) {
      // Selectable button → onVote(id).
      const buttonWidth = Math.min(160, 32 + label.length * 7);
      const buttonSurface = scene.add.graphics();
      buttonSurface.fillStyle(0x1b2740, 1).fillRoundedRect(22, y - 3, buttonWidth, 21, 8);
      buttonSurface.lineStyle(1, 0x00d4ff, 0.16).strokeRoundedRect(22, y - 3, buttonWidth, 21, 8);
      add(buttonSurface);
      add(
        mk(scene, 26, y, label, 'row', COLOR.text, 700)
          .setPadding(7, 3)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', () => {
            sessionAudio.play('uiTap');
            config.onVote(option.id);
          })
      );
    } else {
      add(mk(scene, 26, y, label, 'row', COLOR.dim));
    }
  });

  return container;
}
