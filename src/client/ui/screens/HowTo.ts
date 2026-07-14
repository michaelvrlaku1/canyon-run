// src/client/ui/screens/HowTo.ts — SPEC §9 S3 control-hint overlay, shown on the
// first run of a session. Two hints, dismissed on the first input, shown at most
// once per session. Phaser overlay scene; onDismiss is injected.
import Phaser from 'phaser';
import { sessionAudio } from '../../game/audioHooks';
import { COLOR, FONT, SAFE_WIDTH, VIEW } from './theme';
import type { HowToConfig } from './viewModels';

export const HOWTO_SESSION_KEY = 'canyon-run:howto-seen';

/** True when the control-hint overlay has not yet been shown this session. */
export function shouldShowHowTo(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(HOWTO_SESSION_KEY) !== '1';
  } catch {
    return true;
  }
}

function markHowToSeen(): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(HOWTO_SESSION_KEY, '1');
  } catch {
    // sessionStorage unavailable (private mode / SSR) — non-fatal.
  }
}

export class HowTo extends Phaser.Scene {
  private config!: HowToConfig;

  constructor() {
    super('HowTo');
  }

  init(config: HowToConfig): void {
    this.config = config;
  }

  create(): void {
    if (!shouldShowHowTo()) {
      this.scene.stop();
      return;
    }

    // Dim scrim over the race.
    this.add.rectangle(VIEW.W / 2, VIEW.H / 2, VIEW.W, VIEW.H, 0x0a0e1a, 0.82);

    this.text(VIEW.W / 2, 236, 'HOLD LEFT / RIGHT TO BANK', 18, COLOR.cyan);
    this.text(VIEW.W / 2, 300, 'FLY THROUGH AMBER CHEVRONS TO BOOST', 15, COLOR.amber);
    this.text(VIEW.W / 2, 372, 'TAP TO BEGIN', 11, COLOR.muted);

    // Dismiss on the first input (pointer or key), once.
    this.input.once('pointerdown', () => this.dismiss());
    this.input.keyboard?.once('keydown', () => this.dismiss());
  }

  private dismiss(): void {
    sessionAudio.play('uiTap');
    markHowToSeen();
    this.config.onDismiss?.();
    this.scene.stop();
  }

  private text(x: number, y: number, value: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, value, {
        fontFamily: FONT,
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
        letterSpacing: 1,
        align: 'center',
      })
      .setOrigin(0.5)
      .setWordWrapWidth(SAFE_WIDTH)
      .setAlign('center');
  }
}
