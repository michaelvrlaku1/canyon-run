// src/client/ui/screens/TomorrowPanel.ts — SAUCE §6 Tomorrow Tease + SPEC §6.4
// Tomorrow Vote widget. Composes into the Sector Board at a given top offset.
// The vote options come from the typed voteState; onVote is injected. Once the
// player has voted the widget locks and shows the live tally.
import Phaser from 'phaser';
import { sessionAudio } from '../../game/audioHooks';
import { COLOR, FONT } from './theme';
import { tomorrowTease, voteWidgetModel, type TomorrowConfig } from './betweenDays';

function mk(scene: Phaser.Scene, x: number, y: number, value: string, size: number, color: string, style = 'normal'): Phaser.GameObjects.Text {
  return scene.add.text(x, y, value, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: style, color, letterSpacing: 1 });
}

export function renderTomorrowPanel(scene: Phaser.Scene, config: TomorrowConfig, top: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, top);
  const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
    container.add(o);
    return o;
  };

  add(mk(scene, 14, 0, tomorrowTease(config), 8, COLOR.muted).setWordWrapWidth(352));

  const widget = voteWidgetModel(config.voteState, config.votedFor);
  if (widget.tallying) {
    add(mk(scene, 14, 30, 'VOTE TELEMETRY TALLYING…', 10, COLOR.amber, 'bold'));
    return container;
  }
  add(
    mk(
      scene,
      14,
      22,
      config.statusMessage ??
        (widget.locked
          ? `TOMORROW VOTE — LOCKED (${widget.totalVotes} CAST)`
          : config.canVote
            ? 'TOMORROW VOTE — TAP TO DECIDE'
            : 'COMPLETE A RUN TO UNLOCK VOTE'),
      9,
      widget.locked || !config.canVote ? COLOR.muted : COLOR.amber,
      'bold'
    )
  );

  widget.options.forEach((option, index) => {
    const y = 40 + index * 30;
    const label = `${option.icon} ${option.label}`;

    if (widget.locked) {
      // Read-only tally: selected pick highlighted, percentage bar.
      const color = option.selected ? COLOR.cyan : COLOR.text;
      add(mk(scene, 20, y, label, 12, color, option.selected ? 'bold' : 'normal'));
      add(scene.add.rectangle(190, y + 8, 150, 6, 0x1b2740, 1).setOrigin(0, 0.5));
      add(scene.add.rectangle(190, y + 8, Math.max(1, 1.5 * option.percent), 6, option.selected ? 0x00d4ff : 0x7e93b8, 1).setOrigin(0, 0.5));
      add(mk(scene, 348, y, `${option.percent}%`, 11, color).setOrigin(1, 0));
    } else if (config.canVote) {
      // Selectable button → onVote(id).
      add(
        mk(scene, 20, y, label, 13, COLOR.text, 'bold')
          .setPadding(14, 8)
          .setBackgroundColor('#1B2740')
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', () => {
            sessionAudio.play('uiTap');
            config.onVote(option.id);
          })
      );
    } else {
      add(mk(scene, 20, y, label, 12, COLOR.dim));
    }
  });

  return container;
}
