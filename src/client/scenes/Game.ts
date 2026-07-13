import Phaser from 'phaser';
import { GAME, PHYSICS } from '../../shared/constants';
import { AudioHooks } from '../game/audioHooks';
import { LOCAL_TEST_SECTOR } from '../game/localTestSector';
import { RunTelemetryRecorder } from '../game/runTelemetry';
import {
  TrackBuilder,
  type BoostGate,
  type BranchChoice,
  type DiamondFork,
  type DiamondTemplate,
  type FloatingElement,
} from '../game/trackBuilder';

const { ROT, ACC, MAXS, BOOST_V, BOOST_T, GRIP, HULL } = PHYSICS;

const VIEW_W = GAME.VIEWPORT.WIDTH;
const CYAN = 0x00d4ff;
const AMBER = 0xffb300;
const NAVY = 0x0a0e1a;
const RED = 0xff4757;

type EndState = 'racing' | 'destroyed' | 'finished';
type Spark = {
  dot: Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  life: number;
};

/** Day 1 feel track: deliberately fixed, hand-shaped, and free of generated content. */
export class Game extends Phaser.Scene {
  private trackBuilder!: TrackBuilder;
  private wake!: Phaser.GameObjects.Graphics;
  private ship!: Phaser.GameObjects.Graphics;
  private sparks: Spark[] = [];
  private boostGates: BoostGate[] = [];
  private diamondForks: DiamondFork[] = [];
  private routeChoices: BranchChoice[] = [];
  private floatingElements: FloatingElement[] = [];
  private audioHooks = new AudioHooks();
  private runTelemetry = new RunTelemetryRecorder();
  private gatesHit = 0;
  private checkpointsRecorded = 0;

  private raceClock!: Phaser.GameObjects.Text;
  private speedReadout!: Phaser.GameObjects.Text;
  private hullReadout!: Phaser.GameObjects.Text;
  private statusReadout!: Phaser.GameObjects.Text;
  private stamp!: Phaser.GameObjects.Text;
  private resultTime!: Phaser.GameObjects.Text;
  private retryButton!: Phaser.GameObjects.Text;
  private muteButton!: Phaser.GameObjects.Text;
  private progressBar!: Phaser.GameObjects.Rectangle;

  private keys!: {
    A: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    R: Phaser.Input.Keyboard.Key;
  };
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private heldPointers = new Map<number, 'left' | 'right'>();

  private vx = 0;
  private vy = -70;
  private facing = -Math.PI / 2;
  private hull: number = HULL;
  private elapsed = 0;
  private scrapeIFrames = 0;
  private boostTimer = 0;
  private state: EndState = 'racing';
  private lastStampTap = -Infinity;

  constructor() {
    super('Game');
  }

  preload(): void {
    this.audioHooks.preload();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(NAVY);
    this.trackBuilder = new TrackBuilder(this, LOCAL_TEST_SECTOR);
    const builtTrack = this.trackBuilder.build();
    this.diamondForks = builtTrack.diamondForks;
    this.boostGates = builtTrack.boostGates;
    this.floatingElements = builtTrack.floatingElements;
    this.createWake();
    this.createSparkPool();
    this.createShip();
    this.createHud();
    this.bindControls();

    this.cameras.main.startFollow(this.ship, true, 0.16, 0.16, 0, 115);
    this.resetRun();
  }

  override update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 1 / 30);
    this.updateSparks(dt);

    if (this.state !== 'racing') return;

    const previousElapsed = this.elapsed;
    const previousX = this.ship.x;
    const previousDistance = Phaser.Math.Clamp(
      this.trackBuilder.startY - this.ship.y,
      0,
      this.trackBuilder.layout.trackLength,
    );
    this.elapsed += dt;
    this.scrapeIFrames = Math.max(0, this.scrapeIFrames - dt);
    this.boostTimer = Math.max(0, Math.min(BOOST_T, this.boostTimer - dt));

    const steer = this.steerInput();
    this.facing += steer * ROT * dt;

    const fx = Math.cos(this.facing);
    const fy = Math.sin(this.facing);
    this.vx += fx * ACC * dt;
    this.vy += fy * ACC * dt;

    let speed = Math.hypot(this.vx, this.vy);
    const speedCap = MAXS + (this.boostTimer > 0 ? BOOST_V : 0);
    if (speed > speedCap) {
      const capScale = speedCap / speed;
      this.vx *= capScale;
      this.vy *= capScale;
      speed = speedCap;
    }

    // Grip rotates velocity toward the nose without adding drag, preserving drift energy.
    if (speed > 0) {
      const grip = Math.min(1, this.currentGrip() * dt);
      this.vx = Phaser.Math.Linear(this.vx, fx * speed, grip);
      this.vy = Phaser.Math.Linear(this.vy, fy * speed, grip);
      const alignedSpeed = Math.hypot(this.vx, this.vy);
      if (alignedSpeed > 0) {
        this.vx = (this.vx / alignedSpeed) * speed;
        this.vy = (this.vy / alignedSpeed) * speed;
      }
    }

    this.ship.x += this.vx * dt;
    this.ship.y += this.vy * dt;
    this.ship.rotation = this.facing + Math.PI / 2;

    this.updateForkCommitment();
    this.resolveWallContact();
    this.updateFloatingElements();
    this.updateBoostGates();
    const currentDistance = Phaser.Math.Clamp(
      this.trackBuilder.startY - this.ship.y,
      0,
      this.trackBuilder.layout.trackLength,
    );
    this.runTelemetry.sampleFrame({
      previousTime: previousElapsed,
      currentTime: this.elapsed,
      previousX,
      currentX: this.ship.x,
      previousDistance,
      currentDistance,
      steer,
    });
    this.updateCheckpointSplits(currentDistance);
    this.drawWake();
    this.updateHud();

    if (this.ship.y <= this.trackBuilder.layout.finishY) this.finishRun();
  }

  private centerAt(progress: number): number {
    return this.trackBuilder.centerAt(progress);
  }

  private halfWidthAt(progress: number): number {
    return this.trackBuilder.halfWidthAt(progress);
  }

  private diamondGeometryAt(
    template: DiamondTemplate,
    branch: BranchChoice,
    progress: number,
  ): { center: number; halfWidth: number } {
    return this.trackBuilder.diamondGeometryAt(template, branch, progress);
  }

  private createWake(): void {
    this.wake = this.add.graphics().setDepth(2);
  }

  private floatingElementAvailable(element: FloatingElement): boolean {
    return this.trackBuilder.elementIsAvailable(element, this.diamondForks);
  }

  private currentGrip(): number {
    for (const element of this.floatingElements) {
      if (element.placement.type !== 'DRIFT_ICE' || !this.floatingElementAvailable(element)) continue;
      const { width, length, grip } = element.placement.params;
      if (
        Math.abs(this.ship.x - element.x) <= width / 2 &&
        Math.abs(this.ship.y - element.y) <= length / 2
      ) {
        return grip;
      }
    }
    return GRIP;
  }

  private createShip(): void {
    this.ship = this.add.graphics().setDepth(4);
    this.ship.fillStyle(CYAN, 1);
    this.ship.fillTriangle(0, -17, -10, 12, 0, 8);
    this.ship.fillTriangle(0, -17, 10, 12, 0, 8);
    this.ship.lineStyle(2, 0xe8f1ff, 0.9).strokeTriangle(0, -17, -10, 12, 10, 12);
    this.ship.fillStyle(AMBER, 1).fillTriangle(-4, 12, 4, 12, 0, 24);
  }

  private createSparkPool(): void {
    for (let i = 0; i < 36; i += 1) {
      const dot = this.add.circle(0, 0, i % 3 === 0 ? 2.5 : 1.5, AMBER).setDepth(6).setVisible(false);
      this.sparks.push({ dot, vx: 0, vy: 0, life: 0 });
    }
  }

  private createHud(): void {
    const fixedText = (x: number, y: number, text: string, size: number, color = '#E8F1FF') =>
      this.add
        .text(x, y, text, {
          fontFamily: '"Chakra Petch", "Arial Narrow", monospace',
          fontSize: `${size}px`,
          fontStyle: 'bold',
          color,
          letterSpacing: 1,
        })
        .setScrollFactor(0)
        .setDepth(20);

    this.add.rectangle(190, 35, 380, 70, 0x0a0e1a, 0.92).setScrollFactor(0).setDepth(18);
    this.add.rectangle(190, 70, 380, 1, CYAN, 0.3).setScrollFactor(0).setDepth(19);
    fixedText(14, 9, 'RACE CLOCK', 8, '#7E93B8');
    fixedText(133, 9, 'VELOCITY', 8, '#7E93B8');
    fixedText(245, 9, 'HULL', 8, '#7E93B8');
    this.raceClock = fixedText(14, 25, '0.00', 23);
    this.speedReadout = fixedText(133, 29, '070', 15, '#00D4FF');
    this.hullReadout = fixedText(245, 29, '◆ ◆ ◆', 15, '#00D4FF');
    this.statusReadout = fixedText(14, 78, 'HOLD LEFT / RIGHT TO BANK', 9, '#7E93B8');
    this.muteButton = fixedText(355, 5, this.audioHooks.isMuted() ? '♪×' : '♪', 17, '#FFB300')
      .setOrigin(0.5, 0)
      .setPadding(10, 7)
      .setInteractive({ useHandCursor: true });
    this.muteButton.on('pointerdown', () => {
      this.muteButton.setText(this.audioHooks.toggleMuted() ? '♪×' : '♪');
    });

    this.add.rectangle(371, 334, 3, 470, 0x7e93b8, 0.18).setScrollFactor(0).setDepth(18);
    this.progressBar = this.add
      .rectangle(371, 569, 3, 1, CYAN, 0.95)
      .setOrigin(0.5, 1)
      .setScrollFactor(0)
      .setDepth(19);

    this.stamp = fixedText(190, 232, '', 25, '#FF4757')
      .setOrigin(0.5)
      .setPadding(16, 10)
      .setStroke('#0A0E1A', 8)
      .setVisible(false)
      .setInteractive({ useHandCursor: true });
    this.resultTime = fixedText(190, 286, '', 18).setOrigin(0.5).setVisible(false);
    this.retryButton = fixedText(365, 580, '↻ RETRY', 15, '#0A0E1A')
      .setOrigin(1, 1)
      .setPadding(18, 13)
      .setBackgroundColor('#00D4FF')
      .setVisible(false)
      .setInteractive({ useHandCursor: true });

    this.retryButton.on('pointerdown', () => this.resetRun());
    this.stamp.on('pointerdown', () => {
      const now = this.time.now;
      if (now - this.lastStampTap <= 350) this.resetRun();
      this.lastStampTap = now;
    });
  }

  private bindControls(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.audioHooks.startMusic();
      this.trackPointer(pointer);
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (pointer.isDown) this.trackPointer(pointer);
    });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => this.heldPointers.delete(pointer.id));
    this.input.on('pointerupoutside', (pointer: Phaser.Input.Pointer) =>
      this.heldPointers.delete(pointer.id),
    );
    this.game.events.on(Phaser.Core.Events.BLUR, () => this.heldPointers.clear());

    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.once('keydown', () => this.audioHooks.startMusic());
    this.keys = keyboard.addKeys('A,D,R') as typeof this.keys;
    this.cursors = keyboard.createCursorKeys();
    this.keys.R.on('down', () => {
      if (this.state !== 'racing') this.resetRun();
    });
  }

  private trackPointer(pointer: Phaser.Input.Pointer): void {
    if (this.state !== 'racing') return;
    this.heldPointers.set(pointer.id, pointer.x < VIEW_W / 2 ? 'left' : 'right');
  }

  private steerInput(): number {
    let left = false;
    let right = false;
    for (const side of this.heldPointers.values()) {
      left ||= side === 'left';
      right ||= side === 'right';
    }
    left ||= Boolean(this.keys?.A?.isDown || this.cursors?.left?.isDown);
    right ||= Boolean(this.keys?.D?.isDown || this.cursors?.right?.isDown);
    return Number(right) - Number(left);
  }

  private resolveWallContact(): void {
    const progress = this.trackBuilder.startY - this.ship.y;
    const activeFork = this.diamondForks.find(
      ({ template, choice }) =>
        choice !== null && progress >= template.commit && progress <= template.end,
    );
    const geometry = activeFork
      ? this.diamondGeometryAt(activeFork.template, activeFork.choice as BranchChoice, progress)
      : { center: this.centerAt(progress), halfWidth: this.halfWidthAt(progress) };
    const center = geometry.center;
    const limit = geometry.halfWidth - this.trackBuilder.layout.shipRadius;
    const offset = this.ship.x - center;
    if (Math.abs(offset) <= limit) return;

    const side = Math.sign(offset) || 1;
    this.ship.x = center + side * limit;
    if (this.scrapeIFrames > 0) return;

    this.vx *= 0.6;
    this.vy *= 0.6;
    this.vx -= side * 28;
    this.hull -= 1;
    this.scrapeIFrames = PHYSICS.SCRAPE_IFRAMES;
    this.audioHooks.play('scrape');
    this.spawnSparks(side);
    this.cameras.main.shake(110, 0.006);
    this.hullReadout.setColor('#FFFFFF');
    this.time.delayedCall(90, () => this.hullReadout.setColor('#00D4FF'));

    if (this.hull <= 0) this.destroyShip();
  }

  private updateForkCommitment(): void {
    const progress = this.trackBuilder.startY - this.ship.y;
    const forkIndex = this.diamondForks.findIndex(
      ({ template, choice }) =>
        choice === null && progress >= template.commit && progress <= template.end,
    );
    if (forkIndex < 0) return;

    const fork = this.diamondForks[forkIndex];
    if (!fork) return;
    const choice: BranchChoice = this.ship.x < this.centerAt(fork.template.commit) ? 'L' : 'R';
    const other: BranchChoice = choice === 'L' ? 'R' : 'L';
    fork.choice = choice;
    this.routeChoices[forkIndex] = choice;
    this.runTelemetry.recordRoute(forkIndex, choice);
    fork.branches[other].setVisible(false);
    fork.seal
      .setPosition(
        this.centerAt(fork.template.commit) +
          (other === 'L' ? -fork.template.sealOffset : fork.template.sealOffset),
        this.trackBuilder.startY - fork.template.commit,
      )
      .setVisible(true);
  }

  private spawnSparks(side: number): void {
    let activated = 0;
    for (const spark of this.sparks) {
      if (spark.life > 0) continue;
      spark.life = Phaser.Math.FloatBetween(0.18, 0.42);
      spark.vx = -side * Phaser.Math.Between(35, 120) + Phaser.Math.Between(-20, 20);
      spark.vy = Phaser.Math.Between(-80, 80);
      spark.dot
        .setFillStyle(AMBER)
        .setPosition(this.ship.x + side * 10, this.ship.y)
        .setAlpha(1)
        .setVisible(true);
      activated += 1;
      if (activated === 12) break;
    }
  }

  private spawnBoostBurst(x: number, y: number): void {
    let activated = 0;
    for (const spark of this.sparks) {
      if (spark.life > 0) continue;
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const speed = Phaser.Math.Between(70, 190);
      spark.life = Phaser.Math.FloatBetween(0.2, 0.48);
      spark.vx = Math.cos(angle) * speed;
      spark.vy = Math.sin(angle) * speed;
      spark.dot.setFillStyle(AMBER).setPosition(x, y).setAlpha(1).setVisible(true);
      activated += 1;
      if (activated === 20) break;
    }
  }

  private spawnRepairBurst(x: number, y: number): void {
    let activated = 0;
    for (const spark of this.sparks) {
      if (spark.life > 0) continue;
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const speed = Phaser.Math.Between(55, 145);
      spark.life = Phaser.Math.FloatBetween(0.25, 0.5);
      spark.vx = Math.cos(angle) * speed;
      spark.vy = Math.sin(angle) * speed;
      spark.dot.setFillStyle(AMBER).setPosition(x, y).setAlpha(1).setVisible(true);
      activated += 1;
      if (activated === 16) break;
    }
  }

  private updateFloatingElements(): void {
    if (this.state !== 'racing') return;

    for (const element of this.floatingElements) {
      if (element.placement.type === 'DEBRIS_DRIFT') {
        const { amplitude, phase, driftRate, spinRate, spinAmount } = element.placement.params;
        element.x = element.baseX + Math.sin(this.elapsed * driftRate + phase) * amplitude;
        element.visual
          .setX(element.x)
          .setRotation(Math.sin(this.elapsed * spinRate + phase) * spinAmount);
      } else if (element.placement.type === 'HULL_REPAIR') {
        const { pulseBase, pulseRate, pulseAmount } = element.placement.params;
        element.visual.setScale(pulseBase + Math.sin(this.elapsed * pulseRate) * pulseAmount);
      }

      const available = this.floatingElementAvailable(element);
      element.visual.setVisible(available && !element.consumed);
      if (!available || element.consumed || element.placement.type === 'DRIFT_ICE') continue;

      const collisionRadius = element.placement.params.collisionRadius;
      if (
        Phaser.Math.Distance.Between(this.ship.x, this.ship.y, element.x, element.y) >
        this.trackBuilder.layout.shipRadius + collisionRadius
      ) {
        continue;
      }

      if (element.placement.type === 'DEBRIS_DRIFT') {
        if (this.scrapeIFrames > 0) continue;
        element.consumed = true;
        element.visual.setVisible(false);
        this.applyFloatingHazardImpact(element.x);
      } else {
        element.consumed = true;
        element.visual.setVisible(false);
        this.hull = Math.min(HULL, this.hull + 1);
        this.spawnRepairBurst(element.x, element.y);
        this.cameras.main.flash(90, 255, 179, 0, false);
        this.hullReadout.setColor('#FFFFFF');
        this.statusReadout.setText('HULL RESTORED');
        this.time.delayedCall(420, () => {
          if (this.state === 'racing') {
            this.hullReadout.setColor('#00D4FF');
            this.statusReadout.setText('HOLD LEFT / RIGHT TO BANK');
          }
        });
      }
    }
  }

  private applyFloatingHazardImpact(sourceX: number): void {
    if (this.scrapeIFrames > 0) return;

    const side = Math.sign(this.ship.x - sourceX) || 1;
    this.vx *= 0.6;
    this.vy *= 0.6;
    this.vx += side * 28;
    this.hull -= 1;
    this.scrapeIFrames = PHYSICS.SCRAPE_IFRAMES;
    this.audioHooks.play('scrape');
    this.spawnSparks(-side);
    this.cameras.main.shake(110, 0.006);
    this.hullReadout.setColor('#FFFFFF');
    this.time.delayedCall(90, () => this.hullReadout.setColor('#00D4FF'));

    if (this.hull <= 0) this.destroyShip();
  }

  private updateBoostGates(): void {
    for (const gate of this.boostGates) {
      if (gate.consumed) continue;

      const { definition } = gate;
      const pulse =
        definition.pulseBase + Math.sin(this.time.now * definition.pulseRate) * definition.pulseAmount;
      gate.visual
        .setAlpha(pulse)
        .setScale(definition.scaleBase + pulse * definition.scaleAmount);

      if (
        Math.abs(this.ship.x - gate.x) > definition.hitboxHalfWidth ||
        Math.abs(this.ship.y - gate.y) > definition.hitboxHalfHeight
      ) {
        continue;
      }

      gate.consumed = true;
      this.gatesHit += 1;
      gate.visual.setAlpha(0.2).setScale(1);
      this.boostTimer = BOOST_T;
      this.audioHooks.play('boost');

      const speed = Math.hypot(this.vx, this.vy);
      const boostedSpeed = Math.min(MAXS + BOOST_V, speed + BOOST_V);
      if (speed > 0) {
        this.vx = (this.vx / speed) * boostedSpeed;
        this.vy = (this.vy / speed) * boostedSpeed;
      }

      this.spawnBoostBurst(gate.x, gate.y);
      this.cameras.main.shake(75, 0.004);
    }
  }

  private updateSparks(dt: number): void {
    for (const spark of this.sparks) {
      if (spark.life <= 0) continue;
      spark.life -= dt;
      spark.dot.x += spark.vx * dt;
      spark.dot.y += spark.vy * dt;
      spark.dot.setAlpha(Phaser.Math.Clamp(spark.life * 4, 0, 1));
      if (spark.life <= 0) spark.dot.setVisible(false);
    }
  }

  private drawWake(): void {
    const speed = Math.hypot(this.vx, this.vy);
    const tailX = this.ship.x - Math.cos(this.facing) * 16;
    const tailY = this.ship.y - Math.sin(this.facing) * 16;
    const wakeLength = 10 + (speed / MAXS) * 19;
    this.wake.clear();
    this.wake.lineStyle(5, AMBER, 0.18).lineBetween(
      tailX,
      tailY,
      tailX - Math.cos(this.facing) * wakeLength,
      tailY - Math.sin(this.facing) * wakeLength,
    );
    this.wake.lineStyle(2, AMBER, 0.9).lineBetween(
      tailX,
      tailY,
      tailX - Math.cos(this.facing) * wakeLength * 0.7,
      tailY - Math.sin(this.facing) * wakeLength * 0.7,
    );
  }

  private updateHud(): void {
    const speed = Math.round(Math.hypot(this.vx, this.vy));
    const progress = Phaser.Math.Clamp(
      (this.trackBuilder.startY - this.ship.y) / this.trackBuilder.layout.trackLength,
      0,
      1,
    );
    this.raceClock.setText(this.elapsed.toFixed(2));
    this.speedReadout.setText(speed.toString().padStart(3, '0'));
    this.hullReadout.setText(
      Array.from({ length: HULL }, (_, index) => (index < this.hull ? '◆' : '◇')).join(' '),
    );
    this.progressBar.setSize(3, Math.max(1, 470 * progress));
  }

  private updateCheckpointSplits(progress: number): void {
    while (this.checkpointsRecorded < this.diamondForks.length) {
      const fork = this.diamondForks[this.checkpointsRecorded];
      if (!fork || progress < fork.template.end) break;
      this.runTelemetry.recordCheckpoint(this.checkpointsRecorded, this.elapsed);
      this.checkpointsRecorded += 1;
    }
  }

  private destroyShip(): void {
    this.state = 'destroyed';
    this.vx = 0;
    this.vy = 0;
    this.ship.setVisible(false);
    this.wake.clear();
    this.showEndState('SHIP DESTROYED', RED, `DNF  //  ${this.elapsed.toFixed(2)}s`);
  }

  private finishRun(): void {
    this.state = 'finished';
    this.vx = 0;
    this.vy = 0;
    this.audioHooks.play('finish');
    const submission = this.runTelemetry.assemble(LOCAL_TEST_SECTOR, {
      rawTime: this.elapsed,
      finishX: this.ship.x,
      gatesHit: this.gatesHit,
      hullRemaining: this.hull,
      hullMax: HULL,
    });
    console.log(JSON.stringify(submission));
    console.info('[Canyon Run telemetry]', JSON.stringify(this.runTelemetry.diagnostics()));
    this.showEndState('RUN COMPLETE', AMBER, `TIME  //  ${this.elapsed.toFixed(2)}s`);
  }

  private showEndState(label: string, color: number, detail: string): void {
    this.heldPointers.clear();
    this.statusReadout.setText('R KEY OR THUMB-ZONE RETRY');
    this.stamp.setText(label).setColor(Phaser.Display.Color.IntegerToColor(color).rgba).setVisible(true);
    this.resultTime.setText(detail).setVisible(true);
    this.retryButton.setVisible(true);
    this.lastStampTap = -Infinity;
  }

  private resetRun(): void {
    this.state = 'racing';
    this.elapsed = 0;
    this.hull = HULL;
    this.facing = -Math.PI / 2;
    this.vx = 0;
    this.vy = -70;
    this.scrapeIFrames = 0;
    this.boostTimer = 0;
    this.routeChoices = [];
    this.gatesHit = 0;
    this.checkpointsRecorded = 0;
    this.heldPointers.clear();

    this.ship
      .setPosition(this.centerAt(0), this.trackBuilder.startY)
      .setRotation(0)
      .setAlpha(1)
      .setVisible(true);
    this.runTelemetry.reset(this.ship.x);
    this.wake.clear();
    for (const spark of this.sparks) {
      spark.life = 0;
      spark.dot.setVisible(false);
    }
    for (const gate of this.boostGates) {
      gate.consumed = false;
      gate.visual.setAlpha(1).setScale(1);
    }
    for (const fork of this.diamondForks) {
      fork.choice = null;
      fork.branches.L.setVisible(true);
      fork.branches.R.setVisible(true);
      fork.seal.setVisible(false);
    }
    for (const element of this.floatingElements) {
      element.consumed = false;
      element.x = element.baseX;
      element.visual.setPosition(element.baseX, element.y).setRotation(0).setScale(1).setVisible(true);
    }

    this.cameras.main.stopFollow();
    this.cameras.main.centerOn(this.ship.x, this.ship.y - 115);
    this.cameras.main.startFollow(this.ship, true, 0.16, 0.16, 0, 115);
    this.stamp.setVisible(false);
    this.resultTime.setVisible(false);
    this.retryButton.setVisible(false);
    this.statusReadout.setText('HOLD LEFT / RIGHT TO BANK');
    this.raceClock.setText('0.00');
    this.speedReadout.setText('070');
    this.hullReadout.setText(Array.from({ length: HULL }, () => '◆').join(' '));
    this.progressBar.setSize(3, 1);
  }
}
