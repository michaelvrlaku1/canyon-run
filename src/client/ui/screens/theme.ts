// src/client/ui/screens/theme.ts — Shared visual tokens, mirroring the palette
// and type used by the race HUD in src/client/scenes/Game.ts. Phaser-free.
export const COLOR = {
  navy: '#0A0E1A',
  panel: '#0E1526',
  cyan: '#00D4FF',
  amber: '#FFB300',
  red: '#FF4757',
  text: '#E8F1FF',
  muted: '#7E93B8',
  dim: '#4A5B7A',
  green: '#4ADE80',
  panelHi: '#141D33',
  panelLo: '#0B1120',
  youTint: '#2A2410',
} as const;

export const FONT = '"Chakra Petch", "Arial Narrow", monospace';

export const TYPE = {
  hero: { size: 44, weight: 700 },
  section: { size: 16, weight: 700 },
  row: { size: 12, weight: 500 },
  label: { size: 10, weight: 600, tracking: 0.2, caps: true },
  meta: { size: 9, weight: 600, caps: true },
} as const;

export type TypeStep = keyof typeof TYPE;

export function textStyle(step: TypeStep, color: string, weight: number = TYPE[step].weight): {
  fontFamily: string;
  fontSize: string;
  fontStyle: string;
  color: string;
  letterSpacing: number;
} {
  const token = TYPE[step];
  const tracking = 'tracking' in token ? token.tracking : 0.08;
  return {
    fontFamily: FONT,
    fontSize: `${token.size}px`,
    fontStyle: weight >= 700 ? 'bold' : 'normal',
    color,
    letterSpacing: Math.round(token.size * tracking),
  };
}

export const VIEW = { W: 380, H: 600 } as const;
export const SCREEN_GUTTER = 14;
export const SAFE_WIDTH = VIEW.W - SCREEN_GUTTER * 2;
export const RADIUS = 12;
export const PANEL_PAD = 12;
export const ROW_H = 26;
export const HAIRLINE = { color: 0x00d4ff, alpha: 0.16 } as const;
export const DIVIDER = { color: 0x7e93b8, alpha: 0.09 } as const;

/**
 * Keep dynamic one-line labels inside the 380px safe area. Chakra Petch's
 * uppercase glyphs are roughly 0.65em wide; the conservative estimate also
 * includes the 1px tracking used throughout these screens.
 */
export function fitSingleLineFontSize(
  value: string,
  preferredSize: number,
  maxWidth = SAFE_WIDTH,
  minimumSize = 8,
): number {
  if (value.length === 0) return preferredSize;
  const fitted = Math.floor((maxWidth / value.length - 1) / 0.65);
  return Math.max(minimumSize, Math.min(preferredSize, fitted));
}

export function estimatedTextWidth(value: string, fontSize: number): number {
  return value.length * (fontSize * 0.65 + 1);
}
