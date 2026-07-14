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
} as const;

export const FONT = '"Chakra Petch", "Arial Narrow", monospace';

export const VIEW = { W: 380, H: 600 } as const;
export const SCREEN_GUTTER = 14;
export const SAFE_WIDTH = VIEW.W - SCREEN_GUTTER * 2;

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
