import { Scene } from 'phaser';
import { sessionAudio } from '../game/audioHooks';

const SPRITE_URLS = {
  'space-backdrop': new URL('../assets/sprites/space-backdrop.png', import.meta.url).href,
  ship: new URL('../assets/sprites/ship.png', import.meta.url).href,
  'thruster-flame': new URL('../assets/sprites/thruster-flame.png', import.meta.url).href,
  'ghost-amber': new URL('../assets/sprites/ghost-amber.png', import.meta.url).href,
  'ghost-red': new URL('../assets/sprites/ghost-red.png', import.meta.url).href,
  'ghost-green': new URL('../assets/sprites/ghost-green.png', import.meta.url).href,
  drone: new URL('../assets/sprites/drone.png', import.meta.url).href,
  'hull-heart': new URL('../assets/sprites/hull-heart.png', import.meta.url).href,
  'track-surface': new URL('../assets/sprites/track-surface.png', import.meta.url).href,
} as const;

export class Boot extends Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    sessionAudio.preload();
    for (const [key, url] of Object.entries(SPRITE_URLS)) this.load.image(key, url);
  }

  create(): void {
    this.scene.start('DailyEntry');
  }
}
