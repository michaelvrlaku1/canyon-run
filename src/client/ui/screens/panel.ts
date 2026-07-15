import Phaser from 'phaser';
import { hitTargetBounds, type HitTargetBounds } from './hitTarget';
import { COLOR, HAIRLINE, RADIUS } from './theme';

export type PanelOptions = {
  borderColor?: number;
  borderAlpha?: number;
  glowColor?: number;
  glowAlpha?: number;
};

export function makePanelInteractive(
  panel: Phaser.GameObjects.Graphics,
  bounds: HitTargetBounds,
  onClick: () => void,
): Phaser.GameObjects.Graphics {
  return panel
    .setInteractive({
      hitArea: new Phaser.Geom.Rectangle(bounds.x, bounds.y, bounds.width, bounds.height),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    })
    .on('pointerdown', onClick);
}

function drawGlow(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  color: number,
  alpha: number,
): void {
  const glow = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
  for (let layer = 8; layer >= 1; layer -= 1) {
    const ratio = layer / 8;
    glow.fillStyle(color, (alpha / 8) * (1.3 - ratio * 0.45));
    glow.fillEllipse(x + width / 2, y + height / 2, width * ratio, height * ratio);
  }
}

function drawPanelFill(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
): Phaser.GameObjects.Graphics {
  const shadow = scene.add.graphics();
  shadow.fillStyle(0x02050b, 0.34);
  shadow.fillRoundedRect(x + 1, y + 4, width, height, RADIUS);

  const panel = scene.add.graphics();
  panel.fillGradientStyle(
    Phaser.Display.Color.HexStringToColor(COLOR.panelHi).color,
    Phaser.Display.Color.HexStringToColor(COLOR.panelHi).color,
    Phaser.Display.Color.HexStringToColor(COLOR.panelLo).color,
    Phaser.Display.Color.HexStringToColor(COLOR.panelLo).color,
    1,
    1,
    1,
    1,
  );
  panel.fillRoundedRect(x, y, width, height, RADIUS);
  return panel;
}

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
    drawGlow(scene, x, y, width, height, options.glowColor, options.glowAlpha ?? 0.12);
  }

  const panel = drawPanelFill(scene, x, y, width, height);
  panel.lineStyle(
    1,
    options.borderColor ?? HAIRLINE.color,
    options.borderAlpha ?? HAIRLINE.alpha,
  );
  panel.strokeRoundedRect(x, y, width, height, RADIUS);
  return panel;
}

/** Visible action panel whose exact rectangle is also its ≥44px pointer target. */
export function renderActionPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  onClick: () => void,
  options: PanelOptions = {},
): Phaser.GameObjects.Graphics {
  const bounds = hitTargetBounds(x, y, width, height);
  return makePanelInteractive(
    renderPanel(scene, bounds.x, bounds.y, bounds.width, bounds.height, options),
    bounds,
    onClick,
  );
}

/** Rounded top-lit panel with a quiet dashed perimeter for code entry. */
export function renderDashedPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
): Phaser.GameObjects.Graphics {
  const panel = drawPanelFill(scene, x, y, width, height);
  panel.lineStyle(1, HAIRLINE.color, 0.3);
  const dash = 7;
  const gap = 5;
  for (let dx = x + RADIUS; dx < x + width - RADIUS; dx += dash + gap) {
    panel.lineBetween(dx, y, Math.min(dx + dash, x + width - RADIUS), y);
    panel.lineBetween(dx, y + height, Math.min(dx + dash, x + width - RADIUS), y + height);
  }
  for (let dy = y + RADIUS; dy < y + height - RADIUS; dy += dash + gap) {
    panel.lineBetween(x, dy, x, Math.min(dy + dash, y + height - RADIUS));
    panel.lineBetween(x + width, dy, x + width, Math.min(dy + dash, y + height - RADIUS));
  }
  return panel;
}

export function renderDashedActionPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  onClick: () => void,
): Phaser.GameObjects.Graphics {
  const bounds = hitTargetBounds(x, y, width, height);
  return makePanelInteractive(
    renderDashedPanel(scene, bounds.x, bounds.y, bounds.width, bounds.height),
    bounds,
    onClick,
  );
}
