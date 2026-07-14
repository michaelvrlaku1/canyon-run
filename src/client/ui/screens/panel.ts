import Phaser from 'phaser';
import { COLOR, HAIRLINE, RADIUS } from './theme';

export type PanelOptions = {
  borderColor?: number;
  borderAlpha?: number;
  glowColor?: number;
  glowAlpha?: number;
};

/** Shared top-lit panel surface used by SectorBoard, Debrief, and S7. */
export function renderPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  options: PanelOptions = {},
): Phaser.GameObjects.Graphics {
  if (options.glowColor !== undefined) {
    const glow = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    const alpha = options.glowAlpha ?? 0.12;
    for (let layer = 5; layer >= 1; layer -= 1) {
      glow.fillStyle(options.glowColor, alpha * (layer / 15));
      glow.fillEllipse(x + width / 2, y + height / 2, width * (layer / 5), height * (layer / 5));
    }
  }

  const panel = scene.add.graphics();
  panel.fillGradientStyle(
    Phaser.Display.Color.HexStringToColor(COLOR.panelHi).color,
    Phaser.Display.Color.HexStringToColor(COLOR.panelHi).color,
    Phaser.Display.Color.HexStringToColor(COLOR.panelLo).color,
    Phaser.Display.Color.HexStringToColor(COLOR.panelLo).color,
    1,
  );
  panel.fillRoundedRect(x, y, width, height, RADIUS);
  panel.lineStyle(
    1,
    options.borderColor ?? HAIRLINE.color,
    options.borderAlpha ?? HAIRLINE.alpha,
  );
  panel.strokeRoundedRect(x, y, width, height, RADIUS);
  return panel;
}
