import Phaser from 'phaser';
import type {
  DailyResponse,
  Landing,
  LeaderboardResponse,
  RunSubmission,
  SectorDef,
  SubmitRunResponse,
} from '../../shared/api';
import { GAME, LANDING, PHYSICS } from '../../shared/constants';
import { sessionAudio } from '../game/audioHooks';
import {
  MAX_VISIBLE_SQUADRON_GHOSTS,
  SQUADRON_GHOST_LOAD_KEY,
  type LoadedSquadronGhost,
  type SquadronGhostLoad,
} from '../game/ghostRace';
import { authoredDailySector } from '../game/localTestSector';
import { RunTelemetryRecorder } from '../game/runTelemetry';
import { exportGhost, submitRun } from '../net/api';
import {
  buildResultCard,
  shareResultCard,
  type ResultCardMedal,
} from '../ui/resultCard';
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
const NEAR_MISS_HAZARD_CLEARANCE = 12;
const NEAR_MISS_WALL_CLEARANCE = 8;
const NEAR_MISS_WALL_RELEASE = 16;
const NEAR_MISS_WALL_COOLDOWN = 1.25;
const THRUSTER_RESPONSE_SECONDS = 0.12;
const THRUSTER_TEXTURE_SCALE = 0.5;

type EndState = 'racing' | 'landing' | 'destroyed' | 'finished';
type Spark = {
  dot: Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  life: number;
};
type PendingSubmission = {
  runId: number;
  submission: RunSubmission;
};
type RenderedSquadronGhost = LoadedSquadronGhost & {
  visual: Phaser.GameObjects.Container;
};

/** Day 1 feel track: deliberately fixed, hand-shaped, and free of generated content. */
export class Game extends Phaser.Scene {
  private trackBuilder!: TrackBuilder;
  private speedFx!: Phaser.GameObjects.Graphics;
  private thrusterFlame!: Phaser.GameObjects.Image;
  private ship!: Phaser.GameObjects.Image;
  private sparks: Spark[] = [];
  private boostGates: BoostGate[] = [];
  private diamondForks: DiamondFork[] = [];
  private routeChoices: BranchChoice[] = [];
  private floatingElements: FloatingElement[] = [];
  private squadronGhosts: RenderedSquadronGhost[] = [];
  private audioHooks = sessionAudio;
  private runTelemetry = new RunTelemetryRecorder();
  private gatesHit = 0;
  private checkpointsRecorded = 0;
  private nearMisses = 0;
  private nearMissedElements = new Set<FloatingElement>();
  private wallNearMissArmed = false;
  private wallNearMissCooldown = 0;
  private dnfPending = false;
  private ready = false;
  private dailyResponse: DailyResponse | null = null;
  private currentSector!: SectorDef;
  private pendingSubmission: PendingSubmission | null = null;
  private runId = 0;
  private submissionInFlight = false;
  private debriefOpen = false;
  private bootOverlay: Phaser.GameObjects.Container | null = null;
  private retryAction: () => void = () => this.resetRun();

  private raceClock!: Phaser.GameObjects.Text;
  private speedReadout!: Phaser.GameObjects.Text;
  private hullPips: Phaser.GameObjects.Image[] = [];
  private statusReadout!: Phaser.GameObjects.Text;
  private stamp!: Phaser.GameObjects.Text;
  private resultTime!: Phaser.GameObjects.Text;
  private retryButton!: Phaser.GameObjects.Text;
  private muteButton!: Phaser.GameObjects.Text;
  private nearMissFlash!: Phaser.GameObjects.Text;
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
  private hullMax: number = HULL;
  private elapsed = 0;
  private scrapeIFrames = 0;
  private boostTimer = 0;
  private thrusterLengthScale = 1;
  private thrusterWidthScale = 1;
  private thrusterTintMix = 0;
  private thrusterAlpha = 0;
  private onDriftIce = false;
  private landingElapsed = 0;
  private landingSettledTime = 0;
  private landingOutcome: Landing = 'skip';
  private state: EndState = 'racing';
  private lastStampTap = -Infinity;
  private lastFlashAt = 0;

  constructor() {
    super('Game');
  }

  init(data: { daily?: DailyResponse }): void {
    this.ready = false;
    this.dailyResponse = data.daily ?? null;
  }

  preload(): void {
    this.audioHooks.preload();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(NAVY);
    this.input.once('pointerdown', () => this.audioHooks.startMusic());
    this.input.keyboard?.once('keydown', () => this.audioHooks.startMusic());
    if (!this.dailyResponse) {
      this.showBootPanel('UPLINK LOST', 'DAILY SECTOR NOT LOADED', 'RETURN', () => {
        this.scene.start('DailyEntry');
      });
      return;
    }
    this.initializeGame(authoredDailySector(this.dailyResponse.sectorDef));
  }

  private showBootPanel(
    label: string,
    detail: string,
    actionLabel?: string,
    action?: () => void,
  ): void {
    this.bootOverlay?.destroy(true);
    const children: Phaser.GameObjects.GameObject[] = [
      this.add.rectangle(190, 300, 380, 600, NAVY, 1),
      this.add
        .text(190, 245, label, {
          fontFamily: '"Chakra Petch", "Arial Narrow", monospace',
          fontSize: '24px',
          fontStyle: 'bold',
          color: '#FFB300',
          stroke: '#0A0E1A',
          strokeThickness: 6,
        })
        .setOrigin(0.5),
      this.add
        .text(190, 287, detail, {
          fontFamily: '"Chakra Petch", "Arial Narrow", monospace',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#00D4FF',
          letterSpacing: 1,
        })
        .setOrigin(0.5),
    ];
    if (actionLabel && action) {
      const button = this.add
        .text(190, 350, actionLabel, {
          fontFamily: '"Chakra Petch", "Arial Narrow", monospace',
          fontSize: '17px',
          fontStyle: 'bold',
          color: '#0A0E1A',
          backgroundColor: '#00D4FF',
          padding: { x: 24, y: 14 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      button.on('pointerdown', () => {
        this.audioHooks.play('uiTap');
        action();
      });
      children.push(button);
    }
    this.bootOverlay = this.add.container(0, 0, children).setDepth(200).setScrollFactor(0);
  }

  private initializeGame(sector: SectorDef): void {
    this.bootOverlay?.destroy(true);
    this.bootOverlay = null;
    this.currentSector = sector;
    this.hullMax = sector.oneHullSunday ? 1 : HULL;
    this.trackBuilder = new TrackBuilder(this, sector);
    const builtTrack = this.trackBuilder.build();
    this.add
      .image(VIEW_W / 2, GAME.VIEWPORT.HEIGHT / 2, 'space-backdrop')
      .setOrigin(0.5)
      .setScale(1)
      .setScrollFactor(0)
      .setDepth(0);
    this.diamondForks = builtTrack.diamondForks;
    this.boostGates = builtTrack.boostGates;
    this.floatingElements = builtTrack.floatingElements;
    this.createSparkPool();
    this.createShip();
    this.createHud();
    this.bindControls();
    void this.attachSquadronGhosts();

    this.cameras.main.startFollow(this.ship, true, 0.16, 0.16, 0, 115);
    this.ready = true;
    this.resetRun();
    this.scene.launch('HowTo');
  }

  override update(_time: number, deltaMs: number): void {
    if (!this.ready) return;
    const dt = Math.min(deltaMs / 1000, 1 / 30);
    this.updateSparks(dt);

    if (this.state === 'landing') {
      this.updateSquadronGhosts(this.elapsed);
      this.updateLanding(dt);
      return;
    }
    if (this.state !== 'racing') {
      this.updateThrusterFlame(Math.hypot(this.vx, this.vy), dt);
      return;
    }

    const previousElapsed = this.elapsed;
    const previousX = this.ship.x - this.trackBuilder.layout.telemetryOriginX;
    const previousDistance = Phaser.Math.Clamp(
      this.trackBuilder.startY - this.ship.y,
      0,
      this.trackBuilder.layout.trackLength,
    );
    this.elapsed += dt;
    this.updateSquadronGhosts(this.elapsed);
    this.scrapeIFrames = Math.max(0, this.scrapeIFrames - dt);
    this.wallNearMissCooldown = Math.max(0, this.wallNearMissCooldown - dt);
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
      const currentGrip = this.currentGrip();
      const onDriftIce = currentGrip !== GRIP;
      if (onDriftIce && !this.onDriftIce) this.audioHooks.play('ice');
      this.onDriftIce = onDriftIce;
      const grip = Math.min(1, currentGrip * dt);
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
      currentX: this.ship.x - this.trackBuilder.layout.telemetryOriginX,
      previousDistance,
      currentDistance,
      steer,
    });
    this.updateCheckpointSplits(currentDistance);
    if (this.dnfPending) {
      this.dnfPending = false;
      void this.completeRun(true);
      return;
    }
    this.updateThrusterFlame(Math.hypot(this.vx, this.vy), dt);
    this.updateSpeedFx(speed);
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
    this.thrusterFlame = this.add
      .image(0, 0, 'thruster-flame')
      .setOrigin(0.5, 0)
      .setScale(0.5)
      .setAlpha(0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(50);
    this.ship = this.add.image(0, 0, 'ship').setOrigin(0.5).setScale(0.5).setDepth(51);
  }

  private showShipDamageTint(): void {
    const runId = this.runId;
    this.ship.setAlpha(0.45);
    this.time.delayedCall(120, () => {
      if (runId === this.runId) this.ship.setAlpha(1);
    });
  }

  private async attachSquadronGhosts(): Promise<void> {
    const load = this.registry.get(SQUADRON_GHOST_LOAD_KEY) as SquadronGhostLoad | undefined;
    if (!load || load.date !== this.currentSector.date) return;
    const ghosts = await load.promise;
    if (!this.scene.isActive() || load.date !== this.currentSector.date) return;

    this.squadronGhosts = ghosts.map((ghost) => ({
      ...ghost,
      visual: this.createSquadronGhostVisual(),
    }));
    this.updateSquadronGhosts(this.elapsed);
  }

  private createSquadronGhostVisual(): Phaser.GameObjects.Container {
    const ship = this.add.graphics();
    ship.fillStyle(AMBER, 0.45);
    ship.fillTriangle(0, -14, -8, 10, 0, 6);
    ship.fillTriangle(0, -14, 8, 10, 0, 6);
    ship.lineStyle(1.5, AMBER, 0.9).strokeTriangle(0, -14, -8, 10, 8, 10);
    const marker = this.add
      .text(0, -27, '◇', {
        fontFamily: '"Chakra Petch", "Arial Narrow", monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#FFB300',
      })
      .setOrigin(0.5);
    return this.add.container(0, 0, [ship, marker]).setAlpha(0.4).setDepth(37).setVisible(false);
  }

  private updateSquadronGhosts(elapsed: number): void {
    if (this.squadronGhosts.length === 0) return;
    const playerDistance = this.trackBuilder.startY - this.ship.y;
    const samples = this.squadronGhosts.map((ghost) => ({
      ghost,
      sample: ghost.replay.positionAt(elapsed),
    }));
    const visible = new Set(
      samples
        .filter(({ sample }) => !sample.finished)
        .sort(
          (a, b) =>
            Math.abs(a.sample.d - playerDistance) - Math.abs(b.sample.d - playerDistance),
        )
        .slice(0, MAX_VISIBLE_SQUADRON_GHOSTS)
        .map(({ ghost }) => ghost),
    );

    for (const { ghost, sample } of samples) {
      ghost.visual
        .setPosition(
          sample.x + this.trackBuilder.layout.telemetryOriginX,
          this.trackBuilder.startY - sample.d,
        )
        .setVisible(visible.has(ghost));
    }
  }

  private createSparkPool(): void {
    for (let i = 0; i < 36; i += 1) {
      const dot = this.add.circle(0, 0, i % 3 === 0 ? 2.5 : 1.5, AMBER).setDepth(60).setVisible(false);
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
        .setDepth(102);

    this.add.rectangle(190, 35, 380, 70, 0x0a0e1a, 0.92).setScrollFactor(0).setDepth(100);
    this.add.rectangle(190, 70, 380, 1, CYAN, 0.3).setScrollFactor(0).setDepth(101);
    fixedText(14, 9, 'RACE CLOCK', 8, '#7E93B8');
    fixedText(133, 9, 'VELOCITY', 8, '#7E93B8');
    fixedText(245, 9, 'HULL', 8, '#7E93B8');
    this.raceClock = fixedText(14, 25, '0.00', 23);
    this.speedReadout = fixedText(133, 29, '070', 15, '#00D4FF');
    this.hullPips = Array.from({ length: this.hullMax }, (_, index) =>
      this.add
        .image(254 + index * 23, 38, 'hull-heart')
        .setScale(0.5)
        .setScrollFactor(0)
        .setDepth(102),
    );
    this.statusReadout = fixedText(14, 78, 'HOLD LEFT / RIGHT TO BANK', 9, '#7E93B8');
    this.nearMissFlash = fixedText(190, 126, 'CLOSE!', 22, '#FFB300')
      .setOrigin(0.5)
      .setStroke('#0A0E1A', 7)
      .setVisible(false);
    this.muteButton = fixedText(355, 5, this.audioHooks.isMuted() ? '♪×' : '♪', 17, '#FFB300')
      .setOrigin(0.5, 0)
      .setPadding(10, 7)
      .setInteractive({ useHandCursor: true });
    this.muteButton.on('pointerdown', () => {
      if (!this.audioHooks.isMuted()) this.audioHooks.play('uiTap');
      this.muteButton.setText(this.audioHooks.toggleMuted() ? '♪×' : '♪');
    });

    this.add.rectangle(371, 334, 3, 470, 0x7e93b8, 0.18).setScrollFactor(0).setDepth(100);
    this.progressBar = this.add
      .rectangle(371, 569, 3, 1, CYAN, 0.95)
      .setOrigin(0.5, 1)
      .setScrollFactor(0)
      .setDepth(101);
    this.speedFx = this.add.graphics().setScrollFactor(0).setDepth(35);

    this.stamp = fixedText(190, 232, '', 25, '#FF4757')
      .setOrigin(0.5)
      .setPadding(16, 10)
      .setStroke('#0A0E1A', 8)
      .setVisible(false)
      .setInteractive({ useHandCursor: true });
    this.resultTime = fixedText(190, 286, '', 18)
      .setOrigin(0.5)
      .setAlign('center')
      .setWordWrapWidth(340)
      .setVisible(false);
    this.retryButton = fixedText(365, 580, '↻ RETRY', 15, '#0A0E1A')
      .setOrigin(1, 1)
      .setPadding(18, 13)
      .setBackgroundColor('#00D4FF')
      .setVisible(false)
      .setInteractive({ useHandCursor: true });

    this.retryButton.on('pointerdown', () => {
      this.audioHooks.play('uiTap');
      this.attemptRetry();
    });
    this.stamp.on('pointerdown', () => {
      this.audioHooks.play('uiTap');
      const now = this.time.now;
      if (now - this.lastStampTap <= 350) this.attemptRetry();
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
      if (this.debriefOpen) this.retryFromDebrief();
      else if (this.state !== 'racing') this.attemptRetry();
    });
    keyboard.on('keydown-ENTER', () => {
      if (this.debriefOpen) this.retryFromDebrief();
    });
  }

  private trackPointer(pointer: Phaser.Input.Pointer): void {
    if (this.state !== 'racing' && this.state !== 'landing') return;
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

  private guardedFlash(
    duration: number,
    r: number,
    g: number,
    b: number,
    minGapMs = 600,
  ): void {
    const now = this.time.now;
    if (now - this.lastFlashAt < minGapMs) return;
    this.lastFlashAt = now;
    this.cameras.main.flash(duration, r, g, b, false);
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
    if (Math.abs(offset) <= limit) {
      const clearance = limit - Math.abs(offset);
      if (clearance <= NEAR_MISS_WALL_CLEARANCE && this.wallNearMissCooldown <= 0) {
        this.wallNearMissArmed = true;
      } else if (this.wallNearMissArmed && clearance >= NEAR_MISS_WALL_RELEASE) {
        this.wallNearMissArmed = false;
        this.wallNearMissCooldown = NEAR_MISS_WALL_COOLDOWN;
        this.recordNearMiss();
      }
      return;
    }

    this.wallNearMissArmed = false;
    const side = Math.sign(offset) || 1;
    this.ship.x = center + side * limit;
    if (this.scrapeIFrames > 0) return;

    this.vx *= 0.6;
    this.vy *= 0.6;
    this.vx -= side * 28;
    this.hull -= 1;
    this.runTelemetry.recordScrape(
      this.elapsed,
      this.ship.x - this.trackBuilder.layout.telemetryOriginX,
      Phaser.Math.Clamp(progress, 0, this.trackBuilder.layout.trackLength),
    );
    this.scrapeIFrames = PHYSICS.SCRAPE_IFRAMES;
    this.audioHooks.play('scrape');
    this.spawnSparks(side);
    this.cameras.main.shake(110, 0.006);
    this.showShipDamageTint();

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
    const submittedChoice: BranchChoice = this.currentSector.mirrorMonday ? other : choice;
    fork.choice = choice;
    this.routeChoices[forkIndex] = submittedChoice;
    this.runTelemetry.recordRoute(forkIndex, submittedChoice);
    this.audioHooks.play('forkCommit');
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

  private spawnLandingBurst(x: number, y: number): void {
    let activated = 0;
    for (const spark of this.sparks) {
      if (spark.life > 0) continue;
      const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const speed = Phaser.Math.Between(45, 135);
      spark.life = Phaser.Math.FloatBetween(0.35, 0.65);
      spark.vx = Math.cos(angle) * speed;
      spark.vy = Math.sin(angle) * speed;
      spark.dot
        .setFillStyle(activated % 3 === 0 ? AMBER : CYAN)
        .setPosition(x, y)
        .setAlpha(1)
        .setVisible(true);
      activated += 1;
      if (activated === 28) break;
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
      const contactDistance = this.trackBuilder.layout.shipRadius + collisionRadius;
      const distance = Phaser.Math.Distance.Between(this.ship.x, this.ship.y, element.x, element.y);
      if (
        element.placement.type === 'DEBRIS_DRIFT' &&
        !this.nearMissedElements.has(element) &&
        this.ship.y < element.y &&
        distance > contactDistance &&
        distance <= contactDistance + NEAR_MISS_HAZARD_CLEARANCE
      ) {
        this.nearMissedElements.add(element);
        this.recordNearMiss();
      }
      if (distance > contactDistance) {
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
        this.hull = Math.min(this.hullMax, this.hull + 1);
        this.audioHooks.play('repair');
        this.spawnRepairBurst(element.x, element.y);
        this.statusReadout.setText('HULL RESTORED');
        this.time.delayedCall(420, () => {
          if (this.state === 'racing') {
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
    this.cameras.main.shake(120, 0.007);
    this.showShipDamageTint();

    if (this.hull <= 0) this.destroyShip();
  }

  private recordNearMiss(): void {
    this.nearMisses += 1;
    this.audioHooks.play('nearMiss');
    this.nearMissFlash.setText(`CLOSE!  ×${this.nearMisses}`).setVisible(true);
    const runId = this.runId;
    this.time.delayedCall(360, () => {
      if (runId === this.runId) this.nearMissFlash.setVisible(false);
    });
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
      this.guardedFlash(55, 255, 179, 0);
      this.punchCamera(1.035, 180);
    }
  }

  private punchCamera(zoom: number, duration: number): void {
    const camera = this.cameras.main;
    this.tweens.killTweensOf(camera);
    camera.setZoom(zoom);
    this.tweens.add({ targets: camera, zoom: 1, duration, ease: 'Cubic.Out' });
  }

  private updateSpeedFx(speed: number): void {
    this.speedFx.clear();
    const intensity = Phaser.Math.Clamp(
      (speed - MAXS * 0.62) / (MAXS + BOOST_V - MAXS * 0.62),
      0,
      1,
    );
    if (intensity <= 0) return;
    const boosted = this.boostTimer > 0;
    const count = boosted ? 10 : 6;
    const color = boosted ? AMBER : CYAN;
    const alpha = (boosted ? 0.07 : 0.025) + intensity * (boosted ? 0.08 : 0.045);
    this.speedFx.lineStyle(1, color, alpha);
    for (let index = 0; index < count; index += 1) {
      const left = index % 2 === 0;
      const lane = (index * 37) % 76;
      const x = left ? 10 + lane : VIEW_W - 10 - lane;
      const y = (this.time.now * (0.24 + intensity * 0.16) + index * 83) % 600;
      const length = 10 + intensity * 34 + (index % 3) * 4;
      this.speedFx.lineBetween(x, y, x, y + length);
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

  private updateThrusterFlame(speed: number, dt = 0): void {
    const tailDistance = 31;
    const raceElapsed = this.elapsed + (this.state === 'landing' ? this.landingElapsed : 0);
    const velocityPct = Phaser.Math.Clamp(speed / (MAXS + BOOST_V), 0, 1);
    const launchBurn = 0.5 * Math.max(0, 1 - raceElapsed / 1.5);
    const boostSurge = 0.6 * Phaser.Math.Clamp(this.boostTimer / BOOST_T, 0, 1);
    const velocityTrim = 0.925 + 0.15 * velocityPct;
    const targetLength = Phaser.Math.Clamp(
      (1 + launchBurn + boostSurge) * velocityTrim,
      0.5,
      1.8,
    );
    const targetWidth = 1 + (targetLength - 1) * 0.5;
    const targetTintMix = this.boostTimer > 0 ? boostSurge / 0.6 : 0;
    const flameActive = this.state === 'racing' || (this.state === 'landing' && speed > 0.5);
    const targetAlpha = flameActive ? 0.35 + velocityPct * 0.65 : 0;
    const response = Phaser.Math.Clamp(dt / THRUSTER_RESPONSE_SECONDS, 0, 1);

    this.thrusterLengthScale = Phaser.Math.Linear(
      this.thrusterLengthScale,
      targetLength,
      response,
    );
    this.thrusterWidthScale = Phaser.Math.Linear(
      this.thrusterWidthScale,
      targetWidth,
      response,
    );
    this.thrusterTintMix = Phaser.Math.Linear(
      this.thrusterTintMix,
      targetTintMix,
      response,
    );
    this.thrusterAlpha = Phaser.Math.Linear(this.thrusterAlpha, targetAlpha, response);
    if (targetAlpha === 0 && this.thrusterAlpha < 0.01) this.thrusterAlpha = 0;

    const tint = Phaser.Display.Color.GetColor(
      Math.round(Phaser.Math.Linear(0, 255, this.thrusterTintMix)),
      Math.round(Phaser.Math.Linear(212, 255, this.thrusterTintMix)),
      255,
    );
    this.thrusterFlame
      .setPosition(
        this.ship.x - Math.cos(this.facing) * tailDistance,
        this.ship.y - Math.sin(this.facing) * tailDistance,
      )
      .setRotation(this.ship.rotation)
      .setScale(
        THRUSTER_TEXTURE_SCALE * this.thrusterWidthScale,
        THRUSTER_TEXTURE_SCALE * this.thrusterLengthScale,
      )
      .setTint(tint)
      .setAlpha(this.thrusterAlpha);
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
    this.updateHullPips();
    this.progressBar.setSize(3, Math.max(1, 470 * progress));
  }

  private updateHullPips(): void {
    for (const [index, pip] of this.hullPips.entries()) {
      if (index < this.hull) pip.clearTint().setAlpha(1);
      else pip.setTint(0x555555).setAlpha(0.35);
    }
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
    this.audioHooks.play('crash');
    this.dnfPending = true;
  }

  private finishRun(): void {
    this.state = 'landing';
    this.landingElapsed = 0;
    this.landingSettledTime = 0;
    this.landingOutcome = 'skip';
    this.boostTimer = 0;
    this.audioHooks.play('finish');
    this.runTelemetry.beginLanding(
      this.elapsed,
      this.ship.x - this.trackBuilder.layout.telemetryOriginX,
      this.trackBuilder.layout.trackLength,
    );
    this.statusReadout.setText('LANDING WINDOW  //  DOCK ◆ OR FLY-BY –');
  }

  private updateLanding(dt: number): void {
    const finishY = this.trackBuilder.layout.finishY;
    const bayCenter = this.centerAt(this.trackBuilder.layout.trackLength);
    const bayMouthY = finishY - LANDING.BAY_MOUTH_OFFSET;
    const bayBackY = finishY - LANDING.BAY_LENGTH;
    const innerHalfWidth = LANDING.BAY_HALF_WIDTH - this.trackBuilder.layout.shipRadius;
    const previousTime = this.elapsed + this.landingElapsed;
    const previousX = this.ship.x - this.trackBuilder.layout.telemetryOriginX;
    const previousDistance = this.landingDistance();
    const previousShipX = this.ship.x;
    const previousShipY = this.ship.y;

    this.landingElapsed += dt;
    const steer = this.steerInput();
    this.facing += steer * ROT * dt;
    const inBay =
      this.ship.y <= bayMouthY &&
      this.ship.y >= bayBackY &&
      Math.abs(this.ship.x - bayCenter) < innerHalfWidth;
    if (inBay) {
      const drag = Math.exp(-LANDING.CAPTURE_DRAG * dt);
      this.vx *= drag;
      this.vy *= drag;
    }

    this.ship.x += this.vx * dt;
    this.ship.y += this.vy * dt;
    this.ship.rotation = this.facing + Math.PI / 2;
    const currentTime = this.elapsed + this.landingElapsed;
    const currentDistance = this.landingDistance();
    this.runTelemetry.sampleFrame({
      previousTime,
      currentTime,
      previousX,
      currentX: this.ship.x - this.trackBuilder.layout.telemetryOriginX,
      previousDistance,
      currentDistance,
      steer,
    });
    this.updateThrusterFlame(Math.hypot(this.vx, this.vy), dt);
    this.updateSpeedFx(Math.hypot(this.vx, this.vy));
    this.speedReadout.setText(Math.round(Math.hypot(this.vx, this.vy)).toString().padStart(3, '0'));

    const speed = Math.hypot(this.vx, this.vy);
    const withinRails = this.ship.y <= bayMouthY && this.ship.y >= bayBackY;
    const wasInside = Math.abs(previousShipX - bayCenter) < innerHalfWidth;
    const hitSideWall =
      withinRails && wasInside && Math.abs(this.ship.x - bayCenter) >= innerHalfWidth;
    const hitBackWall =
      previousShipY > bayBackY &&
      this.ship.y <= bayBackY &&
      Math.abs(this.ship.x - bayCenter) <= LANDING.BAY_HALF_WIDTH;
    if ((hitSideWall || hitBackWall) && speed > LANDING.CRASH_MIN_SPEED) {
      this.finishLanding('crash');
      return;
    }

    const centeredInBay =
      this.ship.y <= bayMouthY &&
      this.ship.y >= bayBackY &&
      Math.abs(this.ship.x - bayCenter) < innerHalfWidth;
    this.landingSettledTime = centeredInBay && speed < LANDING.STICK_MAX_SPEED
      ? this.landingSettledTime + dt
      : 0;
    if (this.landingSettledTime >= LANDING.SETTLE_HOLD_S) {
      this.finishLanding('stick');
      return;
    }

    const passedBay = this.ship.y < bayBackY - 36;
    if (passedBay || this.landingElapsed >= LANDING.WINDOW_S) this.finishLanding('skip');
  }

  private landingDistance(): number {
    return this.trackBuilder.layout.trackLength + Phaser.Math.Clamp(
      this.trackBuilder.layout.finishY - this.ship.y,
      0,
      260,
    );
  }

  private finishLanding(outcome: Landing): void {
    const terminalTime = this.elapsed + this.landingElapsed;
    if (outcome !== 'skip') {
      this.runTelemetry.ensureLandingTerminal(
        terminalTime,
        this.ship.x - this.trackBuilder.layout.telemetryOriginX,
        this.landingDistance(),
      );
    }
    this.runTelemetry.resolveLanding(outcome);
    this.landingOutcome = outcome;
    this.state = 'finished';
    this.vx = 0;
    this.vy = 0;
    if (outcome === 'stick') {
      this.audioHooks.play('landStick');
      this.statusReadout.setText('PERFECT LANDING  //  −2.50s');
      this.cameras.main.flash(120, 0, 212, 255, false);
      this.spawnLandingBurst(this.ship.x, this.ship.y);
      this.punchCamera(1.025, 260);
    } else if (outcome === 'crash') {
      this.audioHooks.play('crash');
      this.statusReadout.setText('HARD CONTACT  //  +3.00s');
      this.cameras.main.shake(140, 0.008);
      this.cameras.main.flash(100, 255, 71, 87, false);
    } else {
      this.statusReadout.setText('FLY-BY  //  NEUTRAL');
    }
    void this.completeRun(false);
  }

  private async completeRun(dnf: boolean): Promise<void> {
    if (dnf) this.completeDnfRoute();
    const submission = this.runTelemetry.assemble(this.currentSector, {
      rawTime: this.elapsed,
      finishX: this.ship.x - this.trackBuilder.layout.telemetryOriginX,
      gatesHit: this.gatesHit,
      hullRemaining: Math.max(0, this.hull),
      hullMax: this.hullMax,
      landing: dnf ? 'skip' : this.landingOutcome,
      dnf,
    });
    this.pendingSubmission = { runId: this.runId, submission };
    console.log(JSON.stringify(submission));
    console.info('[Canyon Run telemetry]', JSON.stringify(this.runTelemetry.diagnostics()));
    this.showEndState(
      'SUBMITTING',
      AMBER,
      `LOCAL TIME  //  ${this.elapsed.toFixed(2)}s\nVERIFYING RUN DATA`,
    );
    this.retryButton.setVisible(false);

    await this.submitPendingRun();
  }

  private async submitPendingRun(): Promise<void> {
    const pending = this.pendingSubmission;
    if (!pending || pending.runId !== this.runId || this.submissionInFlight) return;
    const { runId, submission } = pending;
    this.submissionInFlight = true;
    this.retryButton.setVisible(false);
    this.statusReadout.setText('SUBMITTING…');
    const result = await submitRun(submission);

    this.submissionInFlight = false;
    if (runId !== this.runId) return;

    if (!result.ok) {
      if (result.error.status === 401) {
        this.showSessionExpired(submission.rawMetrics.rawTime);
      } else if (result.retryable) {
        this.showSyncFailure(submission.rawMetrics.rawTime);
      } else {
        this.showRunRejected(submission.rawMetrics.rawTime, result.error.message);
      }
      return;
    }
    if (this.dailyResponse && 'rank' in result.data) {
      this.dailyResponse = {
        ...this.dailyResponse,
        userDayState: {
          ...this.dailyResponse.userDayState,
          firstTime: this.dailyResponse.userDayState.firstTime || String(result.data.finalTime),
        },
      };
    }
    this.showDebrief(result.data, Boolean(submission.rawMetrics.dnf));
  }

  private attemptRetry(): void {
    if (this.submissionInFlight || this.debriefOpen) return;
    this.retryAction();
  }

  private showSyncFailure(localTime: number): void {
    this.showEndState(
      'UPLINK LOST',
      RED,
      `LOCAL TIME  //  ${localTime.toFixed(2)}s\nRUN DATA HELD FOR RESYNC`,
    );
    this.retryButton.setText('↻ RESYNC');
    this.retryAction = () => {
      void this.submitPendingRun();
    };
  }

  private showSessionExpired(localTime: number): void {
    this.showEndState(
      'SESSION EXPIRED',
      RED,
      `LOCAL TIME  //  ${localTime.toFixed(2)}s\nREFRESH TO RECONNECT`,
    );
    this.retryButton.setText('↻ REFRESH');
    this.retryAction = () => window.location.reload();
  }

  private showRunRejected(localTime: number, reason: string): void {
    this.showEndState(
      'RUN REJECTED',
      RED,
      `RUN REJECTED — ${reason}\nLOCAL TIME  //  ${localTime.toFixed(2)}s`,
    );
    this.retryButton.setText('↻ RETRY');
    this.retryAction = () => this.resetRun();
  }

  private showDebrief(result: SubmitRunResponse, dnf: boolean): void {
    const pending = this.pendingSubmission;
    if (!pending) return;
    const submission = pending.submission;
    const medal = this.medalForResult(result, dnf);
    const buildCard = (ghostCode?: string): string =>
      buildResultCard({
        sectorCode: this.currentSector.code,
        sectorName: this.currentSector.name,
        label: result.isFirstRun ? 'FIRST RUN' : 'BEST',
        timeSeconds: result.finalTime,
        route: submission.route,
        landing: result.landing,
        medal,
        rivalsDown: 'rivalry' in result ? result.rivalry.rivalsDownToday : 0,
        wraithSlayer: 'rivalry' in result && result.rivalry.wraithSlayer,
        ...(ghostCode ? { ghostCode } : {}),
      });
    const liveBoards = this.registry.get('liveBoards') as
      | { first: LeaderboardResponse; best: LeaderboardResponse }
      | undefined;

    this.debriefOpen = true;
    this.scene.launch('Debrief', {
      run: result,
      medal,
      nemesis: 'nemesis' in result ? result.nemesis : null,
      telemetry: {
        rawTime: submission.rawMetrics.rawTime,
        route: submission.route,
        gatesHit: submission.rawMetrics.gatesHit,
        gatesOnChosenRoute: submission.rawMetrics.gatesOnChosenRoute,
        hullRemaining: submission.rawMetrics.hullRemaining,
        hullMax: submission.rawMetrics.hullMax,
        runNumber: Number(this.dailyResponse?.userDayState.runs ?? 0) + 1,
      },
      onRetry: () => this.retryFromDebrief(),
      onShare: () => void shareResultCard(buildCard()),
      onExportGhost: () => void this.exportGhostCard(buildCard),
      ...(liveBoards ? { boards: { first: liveBoards.first, best: liveBoards.best } } : {}),
      ...(this.dailyResponse
        ? {
            rollover: {
              sectorDate: this.dailyResponse.date,
              serverTime: this.dailyResponse.serverTime,
              onRollover: () => this.refreshForNewDay(),
            },
          }
        : {}),
      ...('routeReport' in result && !liveBoards
        ? { onRouteReport: () => void shareResultCard(this.formatRouteReport(result)) }
        : {}),
      ...(this.dailyResponse
        ? {
            onSectorBoard: () => {
              this.debriefOpen = false;
              this.scene.stop('Debrief');
              this.scene.start('DailyEntry', { daily: this.dailyResponse });
            },
          }
        : {}),
    });
    this.scene.bringToTop('Debrief');
  }

  private completeDnfRoute(): void {
    const defaults = this.trackBuilder.layout.submissionRoute.split('-') as BranchChoice[];
    this.trackBuilder.layout.forks.forEach((_fork, index) => {
      if (this.routeChoices[index]) return;
      const choice = defaults[index] ?? 'L';
      this.routeChoices[index] = choice;
      this.runTelemetry.recordRoute(index, choice);
    });
  }

  private refreshForNewDay(): void {
    this.debriefOpen = false;
    this.registry.remove('liveBoards');
    this.registry.remove(SQUADRON_GHOST_LOAD_KEY);
    this.scene.stop('Debrief');
    this.scene.start('DailyEntry');
  }

  private retryFromDebrief(): void {
    if (this.submissionInFlight) return;
    this.debriefOpen = false;
    this.scene.stop('Debrief');
    this.resetRun();
  }

  private medalForResult(result: SubmitRunResponse, dnf: boolean): ResultCardMedal {
    const closeCalls = this.nearMisses > 0 ? { closeCalls: this.nearMisses } : {};
    if (dnf || !('rank' in result)) {
      const progress = Phaser.Math.Clamp(
        (this.trackBuilder.startY - this.ship.y) / this.trackBuilder.layout.trackLength,
        0,
        1,
      );
      const splits = this.runTelemetry.diagnostics().checkpointSplits;
      return {
        tier: 'dnf',
        lostAtPct: Math.round(progress * 100),
        splitsSurvived: splits.length > 0 ? splits.map((_, index) => `CP${index + 1}`).join(' ') : 'NO SPLITS',
        ...closeCalls,
      };
    }

    switch (result.medal) {
      case 'gold':
        return {
          tier: 'gold',
          sectorRecord: false,
          gapSeconds: Math.max(0, this.currentSector.medalTimes.gold - result.finalTime),
          ...closeCalls,
        };
      case 'silver':
        return {
          tier: 'silver',
          gapSeconds: Math.max(0, result.finalTime - this.currentSector.medalTimes.gold),
          ...closeCalls,
        };
      case 'bronze':
        return {
          tier: 'bronze',
          gapSeconds: Math.max(0, result.finalTime - this.currentSector.medalTimes.silver),
          ...closeCalls,
        };
      default:
        return {
          tier: 'none',
          gapSeconds: Math.max(0, result.finalTime - this.currentSector.medalTimes.bronze),
          ...closeCalls,
        };
    }
  }

  private async exportGhostCard(buildCard: (ghostCode?: string) => string): Promise<void> {
    const result = await exportGhost();
    if (!result.ok) return;
    await shareResultCard(buildCard(result.data.code));
  }

  private formatRouteReport(result: Extract<SubmitRunResponse, { rank: string }>): string {
    const report = result.routeReport;
    return [
      `CANYON RUN — ROUTE REPORT ${this.currentSector.code}`,
      ...(['L-L', 'L-R', 'R-L', 'R-R'] as const).map((route) => {
        const share = Math.round(report.distribution[route] * 100);
        const fastest = report.fastestByRoute[route];
        return `${route} · ${share}% · ${fastest === null ? 'NO TIME' : `${fastest.toFixed(2)}s`}`;
      }),
    ].join('\n');
  }

  private showEndState(label: string, color: number, detail: string): void {
    this.heldPointers.clear();
    this.statusReadout.setText('R KEY OR THUMB-ZONE RETRY');
    this.stamp.setText(label).setColor(Phaser.Display.Color.IntegerToColor(color).rgba).setVisible(true);
    this.resultTime.setText(detail).setVisible(true);
    this.retryButton.setText('↻ RETRY');
    this.retryButton.setVisible(true);
    this.retryAction = () => this.resetRun();
    this.lastStampTap = -Infinity;
  }

  private resetRun(): void {
    this.runId += 1;
    this.debriefOpen = false;
    this.state = 'racing';
    this.elapsed = 0;
    this.hull = this.hullMax;
    this.facing = -Math.PI / 2;
    this.vx = 0;
    this.vy = -70;
    this.scrapeIFrames = 0;
    this.boostTimer = 0;
    this.onDriftIce = false;
    this.landingElapsed = 0;
    this.landingSettledTime = 0;
    this.landingOutcome = 'skip';
    this.routeChoices = [];
    this.gatesHit = 0;
    this.checkpointsRecorded = 0;
    this.nearMisses = 0;
    this.nearMissedElements.clear();
    this.wallNearMissArmed = false;
    this.wallNearMissCooldown = 0;
    this.dnfPending = false;
    this.pendingSubmission = null;
    this.retryAction = () => this.resetRun();
    this.heldPointers.clear();

    this.ship
      .setPosition(this.centerAt(0), this.trackBuilder.startY)
      .setRotation(0)
      .setAlpha(1)
      .setVisible(true);
    this.updateThrusterFlame(Math.hypot(this.vx, this.vy));
    this.updateSquadronGhosts(0);
    this.runTelemetry.reset(this.ship.x - this.trackBuilder.layout.telemetryOriginX);
    if (this.diamondForks.length === 0) {
      const choices = this.trackBuilder.layout.submissionRoute.split('-') as BranchChoice[];
      choices.forEach((choice, index) => {
        this.routeChoices[index] = choice;
        this.runTelemetry.recordRoute(index, choice);
      });
    }
    this.speedFx.clear();
    this.nearMissFlash.setVisible(false);
    this.tweens.killTweensOf(this.cameras.main);
    this.cameras.main.setZoom(1);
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
      element.visual
        .setPosition(element.baseX, element.y)
        .setRotation(0)
        .setScale(element.placement.type === 'DEBRIS_DRIFT' ? 0.5 : 1)
        .setVisible(true);
    }

    this.cameras.main.stopFollow();
    this.cameras.main.centerOn(this.ship.x, this.ship.y - 115);
    this.cameras.main.startFollow(this.ship, true, 0.16, 0.16, 0, 115);
    this.stamp.setVisible(false);
    this.resultTime.setVisible(false);
    this.retryButton.setVisible(false);
    this.retryButton.setText('↻ RETRY');
    this.statusReadout.setText('HOLD LEFT / RIGHT TO BANK');
    this.raceClock.setText('0.00');
    this.speedReadout.setText('070');
    this.updateHullPips();
    this.progressBar.setSize(3, 1);
  }
}
