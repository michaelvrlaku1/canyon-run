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
