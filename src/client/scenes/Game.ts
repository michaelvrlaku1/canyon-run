import Phaser from 'phaser';
import { PHYSICS } from '../../shared/constants';

const { ROT, ACC, MAXS, BOOST_V, BOOST_T, GRIP, HULL } = PHYSICS;

const VIEW_W = 380;
const WORLD_W = 700;
const TRACK_LENGTH = 5200;
const START_Y = TRACK_LENGTH + 300;
const FINISH_Y = 300;
const SHIP_RADIUS = 10;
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
type BoostGate = {
  visual: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  consumed: boolean;
};
type BranchChoice = 'L' | 'R';
type DiamondTemplate = {
  start: number;
  end: number;
  commit: number;
  safeBranch: BranchChoice;
  safeHalfWidth: number;
  riskHalfWidth: number;
  safeOffset: number;
  riskOffset: number;
  safeWiggle: number;
  safeWiggleCycles: number;
  riskPips: number;
};
type DiamondFork = {
  template: DiamondTemplate;
  branches: Record<BranchChoice, Phaser.GameObjects.Graphics>;
  seal: Phaser.GameObjects.Graphics;
  choice: BranchChoice | null;
};
type FloatingElementType = 'DEBRIS_DRIFT' | 'DRIFT_ICE' | 'HULL_REPAIR';
type FloatingElementPlacement = {
  type: FloatingElementType;
  progress: number;
  lane: number;
  params: {
    amplitude?: number;
    phase?: number;
    length?: number;
    width?: number;
    forkIndex?: number;
    branch?: BranchChoice;
  };
};
type FloatingElement = {
  placement: FloatingElementPlacement;
  visual: Phaser.GameObjects.Graphics;
  baseX: number;
  x: number;
  y: number;
  consumed: boolean;
};

const BOOST_GATE_LAYOUT = [
  { progress: 900, offset: 0 },
  { progress: 2050, offset: 48 },
  { progress: 3260, offset: -24 },
  { progress: 4380, offset: 0 },
] as const;

const DIAMOND_TEMPLATES: readonly DiamondTemplate[] = [
  {
    start: 1200,
    end: 1950,
    commit: 1320,
    safeBranch: 'L',
    safeHalfWidth: 44,
    riskHalfWidth: 32,
    safeOffset: 68,
    riskOffset: 48,
    safeWiggle: 24,
    safeWiggleCycles: 4,
    riskPips: 1,
  },
  {
    start: 3450,
    end: 4250,
    commit: 3570,
    safeBranch: 'R',
    safeHalfWidth: 42,
    riskHalfWidth: 24,
    safeOffset: 72,
    riskOffset: 52,
    safeWiggle: 38,
    safeWiggleCycles: 6,
    riskPips: 3,
  },
];

const FLOATING_ELEMENT_PLACEMENTS: readonly FloatingElementPlacement[] = [
  { type: 'DEBRIS_DRIFT', progress: 650, lane: -0.35, params: { amplitude: 18, phase: 0.4 } },
  { type: 'DEBRIS_DRIFT', progress: 2300, lane: 0.42, params: { amplitude: 22, phase: 2.1 } },
  { type: 'DRIFT_ICE', progress: 2800, lane: 0.38, params: { length: 190, width: 76 } },
  {
    type: 'DEBRIS_DRIFT',
    progress: 3900,
    lane: 0.15,
    params: { amplitude: 14, phase: 4.2, forkIndex: 1, branch: 'L' },
  },
  { type: 'DEBRIS_DRIFT', progress: 4550, lane: -0.4, params: { amplitude: 20, phase: 5.5 } },
  { type: 'HULL_REPAIR', progress: 2580, lane: -0.72, params: {} },
  { type: 'HULL_REPAIR', progress: 4860, lane: 0.58, params: {} },
] as const;

/** Day 1 feel track: deliberately fixed, hand-shaped, and free of generated content. */
export class Game extends Phaser.Scene {
  private track!: Phaser.GameObjects.Graphics;
  private wake!: Phaser.GameObjects.Graphics;
  private ship!: Phaser.GameObjects.Graphics;
  private sparks: Spark[] = [];
  private boostGates: BoostGate[] = [];
  private diamondForks: DiamondFork[] = [];
  private routeChoices: BranchChoice[] = [];
  private floatingElements: FloatingElement[] = [];

  private raceClock!: Phaser.GameObjects.Text;
  private speedReadout!: Phaser.GameObjects.Text;
  private hullReadout!: Phaser.GameObjects.Text;
  private statusReadout!: Phaser.GameObjects.Text;
  private stamp!: Phaser.GameObjects.Text;
  private resultTime!: Phaser.GameObjects.Text;
  private retryButton!: Phaser.GameObjects.Text;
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
  private hull = HULL;
  private elapsed = 0;
  private scrapeIFrames = 0;
  private boostTimer = 0;
  private state: EndState = 'racing';
  private lastStampTap = -Infinity;

  constructor() {
    super('Game');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(NAVY);
    this.drawTrack();
    this.createDiamondForks();
    this.createBoostGates();
    this.createFloatingElements();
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
    this.drawWake();
    this.updateHud();

    if (this.ship.y <= FINISH_Y) this.finishRun();
  }

  private centerAt(progress: number): number {
    const p = Phaser.Math.Clamp(progress / TRACK_LENGTH, 0, 1);
    return (
      WORLD_W / 2 +
      108 * Math.sin(p * 12.5 + 0.35) +
      54 * Math.sin(p * 28.2 + 2.1) +
      20 * Math.sin(p * 55.4 + 0.8)
    );
  }

  private halfWidthAt(progress: number): number {
    const p = Phaser.Math.Clamp(progress / TRACK_LENGTH, 0, 1);
    return 102 + 13 * Math.sin(p * 19 + 1.2) + 8 * Math.sin(p * 41 + 0.3) - p * 9;
  }

  private drawTrack(): void {
    this.track = this.add.graphics().setDepth(0);
    this.track.fillStyle(0x060913, 1).fillRect(0, 0, WORLD_W, START_Y + 280);

    const left: Phaser.Math.Vector2[] = [];
    const right: Phaser.Math.Vector2[] = [];
    for (let progress = 0; progress <= TRACK_LENGTH; progress += 24) {
      const y = START_Y - progress;
      const center = this.centerAt(progress);
      const halfWidth = this.halfWidthAt(progress);
      left.push(new Phaser.Math.Vector2(center - halfWidth, y));
      right.push(new Phaser.Math.Vector2(center + halfWidth, y));
    }

    const corridor = [...left, ...right.reverse()];
    this.track.fillStyle(0x0e1526, 1).fillPoints(corridor, true);
    this.track.lineStyle(18, 0x111a2f, 1).strokePoints(left, false);
    this.track.lineStyle(18, 0x111a2f, 1).strokePoints([...right].reverse(), false);
    this.track.lineStyle(2, CYAN, 0.72).strokePoints(left, false);
    this.track.lineStyle(2, CYAN, 0.72).strokePoints([...right].reverse(), false);

    for (let progress = 180; progress < TRACK_LENGTH; progress += 250) {
      const y = START_Y - progress;
      const center = this.centerAt(progress);
      this.track.lineStyle(1, CYAN, 0.09).lineBetween(
        center - this.halfWidthAt(progress) + 12,
        y,
        center + this.halfWidthAt(progress) - 12,
        y,
      );
    }

    const finishCenter = this.centerAt(TRACK_LENGTH);
    const finishHalf = this.halfWidthAt(TRACK_LENGTH) - 4;
    this.track.lineStyle(8, AMBER, 0.25).lineBetween(
      finishCenter - finishHalf,
      FINISH_Y,
      finishCenter + finishHalf,
      FINISH_Y,
    );
    this.track.lineStyle(2, AMBER, 1).lineBetween(
      finishCenter - finishHalf,
      FINISH_Y,
      finishCenter + finishHalf,
      FINISH_Y,
    );

    // The base corridor is removed inside each fork before its two authored branches are drawn.
    for (const fork of DIAMOND_TEMPLATES) {
      this.track.fillStyle(0x060913, 1).fillRect(0, START_Y - fork.end, WORLD_W, fork.end - fork.start);
    }
  }

  private createDiamondForks(): void {
    this.diamondForks = DIAMOND_TEMPLATES.map((template) => {
      const branches = {
        L: this.drawDiamondBranch(template, 'L'),
        R: this.drawDiamondBranch(template, 'R'),
      };
      const mouthX = this.centerAt(template.commit);
      const mouthY = START_Y - template.commit;
      const seal = this.add.graphics({ x: mouthX, y: mouthY }).setDepth(2).setVisible(false);
      seal.lineStyle(5, AMBER, 0.24);
      seal.lineBetween(-18, -15, 18, 15).lineBetween(18, -15, -18, 15);
      seal.lineStyle(2, AMBER, 1);
      seal.lineBetween(-18, -15, 18, 15).lineBetween(18, -15, -18, 15);

      this.drawForkSignage(template);
      return { template, branches, seal, choice: null };
    });
  }

  private drawDiamondBranch(
    template: DiamondTemplate,
    branch: BranchChoice,
  ): Phaser.GameObjects.Graphics {
    const visual = this.add.graphics().setDepth(1);
    const left: Phaser.Math.Vector2[] = [];
    const right: Phaser.Math.Vector2[] = [];

    for (let progress = template.start; progress <= template.end; progress += 10) {
      const geometry = this.diamondGeometryAt(template, branch, progress);
      const y = START_Y - progress;
      left.push(new Phaser.Math.Vector2(geometry.center - geometry.halfWidth, y));
      right.push(new Phaser.Math.Vector2(geometry.center + geometry.halfWidth, y));
    }

    const corridor = [...left, ...right.slice().reverse()];
    visual.fillStyle(0x0e1526, 1).fillPoints(corridor, true);
    visual.lineStyle(16, 0x111a2f, 1).strokePoints(left, false);
    visual.lineStyle(16, 0x111a2f, 1).strokePoints(right, false);
    visual.lineStyle(2, CYAN, 0.72).strokePoints(left, false);
    visual.lineStyle(2, CYAN, 0.72).strokePoints(right, false);
    return visual;
  }

  private drawForkSignage(template: DiamondTemplate): void {
    const progress = template.start - 105;
    const y = START_Y - progress;
    const center = this.centerAt(progress);
    const safeSign = '▬▬▬';
    const riskSign = `▬  ${Array.from({ length: template.riskPips }, () => '⚠').join(' ')}`;

    for (const branch of ['L', 'R'] as const) {
      const isSafe = branch === template.safeBranch;
      this.add
        .text(center + (branch === 'L' ? -62 : 62), y, isSafe ? safeSign : riskSign, {
          fontFamily: '"Chakra Petch", "Arial Narrow", monospace',
          fontSize: '14px',
          fontStyle: 'bold',
          color: isSafe ? '#00D4FF' : '#FFB300',
          stroke: '#0A0E1A',
          strokeThickness: 5,
        })
        .setOrigin(0.5)
        .setDepth(5);
    }

    const commitment = this.add.graphics().setDepth(2);
    const commitCenter = this.centerAt(template.commit);
    const commitY = START_Y - template.commit;
    const commitHalf = this.halfWidthAt(template.commit) - 4;
    commitment.lineStyle(5, AMBER, 0.18).lineBetween(
      commitCenter - commitHalf,
      commitY,
      commitCenter + commitHalf,
      commitY,
    );
    commitment.lineStyle(2, AMBER, 0.9).lineBetween(
      commitCenter - commitHalf,
      commitY,
      commitCenter + commitHalf,
      commitY,
    );
  }

  private diamondGeometryAt(
    template: DiamondTemplate,
    branch: BranchChoice,
    progress: number,
  ): { center: number; halfWidth: number } {
    const t = Phaser.Math.Clamp((progress - template.start) / (template.end - template.start), 0, 1);
    const envelope = Math.sin(Math.PI * t);
    const isSafe = branch === template.safeBranch;
    const side = branch === 'L' ? -1 : 1;
    const branchOffset = isSafe
      ? envelope *
        (template.safeOffset +
          template.safeWiggle * Math.sin(template.safeWiggleCycles * Math.PI * 2 * t))
      : envelope * template.riskOffset;
    const targetHalfWidth = isSafe ? template.safeHalfWidth : template.riskHalfWidth;

    return {
      center: this.centerAt(progress) + side * branchOffset,
      halfWidth: Phaser.Math.Linear(this.halfWidthAt(progress), targetHalfWidth, envelope),
    };
  }

  private createWake(): void {
    this.wake = this.add.graphics().setDepth(2);
  }

  private createBoostGates(): void {
    this.boostGates = BOOST_GATE_LAYOUT.map(({ progress, offset }) => {
      const x = this.centerAt(progress) + offset;
      const y = START_Y - progress;
      const visual = this.add.graphics({ x, y }).setDepth(3);

      visual.lineStyle(7, AMBER, 0.2);
      visual.beginPath();
      visual.moveTo(-34, 10);
      visual.lineTo(-18, -10);
      visual.lineTo(-2, 10);
      visual.moveTo(2, 10);
      visual.lineTo(18, -10);
      visual.lineTo(34, 10);
      visual.strokePath();
      visual.lineStyle(3, AMBER, 1);
      visual.beginPath();
      visual.moveTo(-34, 10);
      visual.lineTo(-18, -10);
      visual.lineTo(-2, 10);
      visual.moveTo(2, 10);
      visual.lineTo(18, -10);
      visual.lineTo(34, 10);
      visual.strokePath();

      return { visual, x, y, consumed: false };
    });
  }

  private createFloatingElements(): void {
    this.floatingElements = FLOATING_ELEMENT_PLACEMENTS.map((placement) => {
      const position = this.floatingElementPosition(placement);
      const visual = this.add.graphics({ x: position.x, y: position.y }).setDepth(3);

      if (placement.type === 'DEBRIS_DRIFT') {
        visual.fillStyle(RED, 0.22).fillCircle(0, 0, 18);
        visual.fillStyle(0x341721, 1).fillPoints(
          [
            new Phaser.Math.Vector2(-12, -8),
            new Phaser.Math.Vector2(-3, -14),
            new Phaser.Math.Vector2(11, -9),
            new Phaser.Math.Vector2(14, 4),
            new Phaser.Math.Vector2(5, 13),
            new Phaser.Math.Vector2(-10, 10),
            new Phaser.Math.Vector2(-15, 1),
          ],
          true,
        );
        visual.lineStyle(3, RED, 0.95).strokeCircle(0, 0, 13);
        visual.fillStyle(AMBER, 0.8).fillCircle(-4, -3, 2);
      } else if (placement.type === 'DRIFT_ICE') {
        const width = placement.params.width ?? 76;
        const length = placement.params.length ?? 190;
        visual.fillStyle(CYAN, 0.08).fillRoundedRect(-width / 2, -length / 2, width, length, 12);
        visual.lineStyle(2, CYAN, 0.62).strokeRoundedRect(
          -width / 2,
          -length / 2,
          width,
          length,
          12,
        );
        for (let y = -length / 2 + 22; y < length / 2; y += 34) {
          visual.lineStyle(2, 0x8be9ff, 0.35).lineBetween(-width / 2 + 9, y + 10, width / 2 - 9, y - 10);
        }
      } else {
        visual.fillStyle(AMBER, 0.18).fillCircle(0, 0, 21);
        visual.fillStyle(NAVY, 1).fillPoints(
          [
            new Phaser.Math.Vector2(0, -15),
            new Phaser.Math.Vector2(15, 0),
            new Phaser.Math.Vector2(0, 15),
            new Phaser.Math.Vector2(-15, 0),
          ],
          true,
        );
        visual.lineStyle(3, AMBER, 1).strokePoints(
          [
            new Phaser.Math.Vector2(0, -15),
            new Phaser.Math.Vector2(15, 0),
            new Phaser.Math.Vector2(0, 15),
            new Phaser.Math.Vector2(-15, 0),
          ],
          true,
        );
        visual.fillStyle(0xe8f1ff, 1).fillRect(-3, -9, 6, 18).fillRect(-9, -3, 18, 6);
      }

      return {
        placement,
        visual,
        baseX: position.x,
        x: position.x,
        y: position.y,
        consumed: false,
      };
    });
  }

  private floatingElementPosition(placement: FloatingElementPlacement): { x: number; y: number } {
    const forkIndex = placement.params.forkIndex;
    const branch = placement.params.branch;
    const geometry =
      forkIndex !== undefined && branch
        ? this.diamondGeometryAt(DIAMOND_TEMPLATES[forkIndex], branch, placement.progress)
        : { center: this.centerAt(placement.progress), halfWidth: this.halfWidthAt(placement.progress) };

    return {
      x: geometry.center + placement.lane * Math.max(0, geometry.halfWidth - 20),
      y: START_Y - placement.progress,
    };
  }

  private floatingElementAvailable(element: FloatingElement): boolean {
    const forkIndex = element.placement.params.forkIndex;
    const branch = element.placement.params.branch;
    if (forkIndex === undefined || !branch) return true;
    const choice = this.diamondForks[forkIndex].choice;
    return choice === null || choice === branch;
  }

  private currentGrip(): number {
    for (const element of this.floatingElements) {
      if (element.placement.type !== 'DRIFT_ICE' || !this.floatingElementAvailable(element)) continue;
      const width = element.placement.params.width ?? 76;
      const length = element.placement.params.length ?? 190;
      if (
        Math.abs(this.ship.x - element.x) <= width / 2 &&
        Math.abs(this.ship.y - element.y) <= length / 2
      ) {
        return 1.4;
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
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.trackPointer(pointer));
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
    const progress = START_Y - this.ship.y;
    const activeFork = this.diamondForks.find(
      ({ template, choice }) =>
        choice !== null && progress >= template.commit && progress <= template.end,
    );
    const geometry = activeFork
      ? this.diamondGeometryAt(activeFork.template, activeFork.choice as BranchChoice, progress)
      : { center: this.centerAt(progress), halfWidth: this.halfWidthAt(progress) };
    const center = geometry.center;
    const limit = geometry.halfWidth - SHIP_RADIUS;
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
    this.spawnSparks(side);
    this.cameras.main.shake(110, 0.006);
    this.hullReadout.setColor('#FFFFFF');
    this.time.delayedCall(90, () => this.hullReadout.setColor('#00D4FF'));

    if (this.hull <= 0) this.destroyShip();
  }

  private updateForkCommitment(): void {
    const progress = START_Y - this.ship.y;
    const forkIndex = this.diamondForks.findIndex(
      ({ template, choice }) =>
        choice === null && progress >= template.commit && progress <= template.end,
    );
    if (forkIndex < 0) return;

    const fork = this.diamondForks[forkIndex];
    const choice: BranchChoice = this.ship.x < this.centerAt(fork.template.commit) ? 'L' : 'R';
    const other: BranchChoice = choice === 'L' ? 'R' : 'L';
    fork.choice = choice;
    this.routeChoices[forkIndex] = choice;
    fork.branches[other].setVisible(false);
    fork.seal
      .setPosition(
        this.centerAt(fork.template.commit) + (other === 'L' ? -38 : 38),
        START_Y - fork.template.commit,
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
        const amplitude = element.placement.params.amplitude ?? 0;
        const phase = element.placement.params.phase ?? 0;
        element.x = element.baseX + Math.sin(this.elapsed * 0.9 + phase) * amplitude;
        element.visual.setX(element.x).setRotation(Math.sin(this.elapsed * 0.55 + phase) * 0.3);
      } else if (element.placement.type === 'HULL_REPAIR') {
        element.visual.setScale(0.96 + Math.sin(this.elapsed * 5) * 0.08);
      }

      const available = this.floatingElementAvailable(element);
      element.visual.setVisible(available && !element.consumed);
      if (!available || element.consumed || element.placement.type === 'DRIFT_ICE') continue;

      const collisionRadius = element.placement.type === 'HULL_REPAIR' ? 17 : 13;
      if (Phaser.Math.Distance.Between(this.ship.x, this.ship.y, element.x, element.y) > SHIP_RADIUS + collisionRadius) {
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
    this.spawnSparks(-side);
    this.cameras.main.shake(110, 0.006);
    this.hullReadout.setColor('#FFFFFF');
    this.time.delayedCall(90, () => this.hullReadout.setColor('#00D4FF'));

    if (this.hull <= 0) this.destroyShip();
  }

  private updateBoostGates(): void {
    for (const gate of this.boostGates) {
      if (gate.consumed) continue;

      const pulse = 0.82 + Math.sin(this.time.now * 0.007) * 0.18;
      gate.visual.setAlpha(pulse).setScale(0.96 + pulse * 0.05);

      if (Math.abs(this.ship.x - gate.x) > 45 || Math.abs(this.ship.y - gate.y) > 22) continue;

      gate.consumed = true;
      gate.visual.setAlpha(0.2).setScale(1);
      this.boostTimer = BOOST_T;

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
    const progress = Phaser.Math.Clamp((START_Y - this.ship.y) / TRACK_LENGTH, 0, 1);
    this.raceClock.setText(this.elapsed.toFixed(2));
    this.speedReadout.setText(speed.toString().padStart(3, '0'));
    this.hullReadout.setText(
      Array.from({ length: HULL }, (_, index) => (index < this.hull ? '◆' : '◇')).join(' '),
    );
    this.progressBar.setSize(3, Math.max(1, 470 * progress));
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
    console.info(`[Canyon Run] route ${this.routeChoices.join('-')}`);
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
    this.heldPointers.clear();

    this.ship
      .setPosition(this.centerAt(0), START_Y)
      .setRotation(0)
      .setAlpha(1)
      .setVisible(true);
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
