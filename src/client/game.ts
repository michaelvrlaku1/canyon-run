import Phaser from 'phaser';
import { Boot } from './scenes/Boot';
import { Game as RaceScene } from './scenes/Game';
import { DailyEntry } from './scenes/DailyEntry';
import { HowTo } from './ui/screens/HowTo';
import { SectorBoard } from './ui/screens/SectorBoard';
import { Debrief } from './ui/screens/Debrief';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  backgroundColor: '#0A0E1A',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 380,
    height: 600,
  },
  render: {
    antialias: true,
    roundPixels: false,
  },
  input: {
    activePointers: 3,
  },
  scene: [Boot, DailyEntry, SectorBoard, RaceScene, HowTo, Debrief],
};

new Phaser.Game(config);
