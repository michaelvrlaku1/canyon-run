import Phaser from 'phaser';
import type { Route, RouteDefinition, SectorDef } from '../../shared/api';

export type BranchChoice = 'L' | 'R';

export type DiamondTemplate = {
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
  signageLead: number;
  sealOffset: number;
};

type ForkBinding = {
  forkIndex?: number;
  branch?: BranchChoice;
};

export type DebrisPlacement = {
  type: 'DEBRIS_DRIFT';
  progress: number;
  lane: number;
  params: ForkBinding & {
    amplitude: number;
    phase: number;
    driftRate: number;
    spinRate: number;
    spinAmount: number;
    collisionRadius: number;
  };
};

export type DriftIcePlacement = {
  type: 'DRIFT_ICE';
  progress: number;
  lane: number;
  params: ForkBinding & {
    length: number;
    width: number;
    grip: number;
  };
};

export type HullRepairPlacement = {
  type: 'HULL_REPAIR';
  progress: number;
  lane: number;
  params: ForkBinding & {
    collisionRadius: number;
    pulseBase: number;
    pulseAmount: number;
    pulseRate: number;
  };
};

export type FloatingElementPlacement =
  | DebrisPlacement
  | DriftIcePlacement
  | HullRepairPlacement;

export type TrackLayout = {
  worldWidth: number;
  trackLength: number;
  startPadding: number;
  finishY: number;
  shipRadius: number;
  telemetryOriginX: number;
  submissionRoute: Route;
  canyon: {
    centerline?: ReadonlyArray<readonly [x: number, progress: number]>;
    centerWaves: ReadonlyArray<{ amplitude: number; frequency: number; phase: number }>;
    halfWidthBase: number;
    halfWidthWaves: ReadonlyArray<{ amplitude: number; frequency: number; phase: number }>;
    halfWidthTaper: number;
  };
  forks: readonly DiamondTemplate[];
  boostGates: ReadonlyArray<{
    progress: number;
    offset: number;
    hitboxHalfWidth: number;
    hitboxHalfHeight: number;
    pulseBase: number;
    pulseAmount: number;
    pulseRate: number;
    scaleBase: number;
    scaleAmount: number;
  }>;
  elements: readonly FloatingElementPlacement[];
};

export type ClientSectorDef = SectorDef & { track: TrackLayout };

export type BoostGate = {
  definition: TrackLayout['boostGates'][number];
  visual: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  consumed: boolean;
};

export type DiamondFork = {
  template: DiamondTemplate;
  branches: Record<BranchChoice, Phaser.GameObjects.Graphics>;
  seal: Phaser.GameObjects.Graphics;
  choice: BranchChoice | null;
};

export type FloatingElement = {
  placement: FloatingElementPlacement;
  visual: Phaser.GameObjects.Graphics;
  baseX: number;
  x: number;
  y: number;
  consumed: boolean;
};

export type BuiltTrack = {
  boostGates: BoostGate[];
  diamondForks: DiamondFork[];
  floatingElements: FloatingElement[];
};

const CYAN = 0x00d4ff;
const AMBER = 0xffb300;
const NAVY = 0x0a0e1a;
const RED = 0xff4757;

export class TrackBuilder {
  readonly layout: TrackLayout;
  readonly startY: number;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly sector: SectorDef,
  ) {
    this.layout = hasTrackLayout(sector) ? sector.track : trackLayoutFromSector(sector);
    this.startY = this.layout.trackLength + this.layout.startPadding;
  }

  build(): BuiltTrack {
    this.drawTrack();
    const diamondForks = this.createDiamondForks();
    return {
      diamondForks,
      boostGates: this.createBoostGates(),
      floatingElements: this.createFloatingElements(),
    };
  }

  centerAt(progress: number): number {
    const centerline = this.layout.canyon.centerline;
    if (centerline && centerline.length > 0) {
      return this.layout.worldWidth / 2 + interpolateCenterline(centerline, progress);
    }
    const p = Phaser.Math.Clamp(progress / this.layout.trackLength, 0, 1);
    return (
      this.layout.worldWidth / 2 +
      this.layout.canyon.centerWaves.reduce(
        (sum, wave) => sum + wave.amplitude * Math.sin(p * wave.frequency + wave.phase),
        0,
      )
    );
  }

  halfWidthAt(progress: number): number {
    const p = Phaser.Math.Clamp(progress / this.layout.trackLength, 0, 1);
    return (
      this.layout.canyon.halfWidthBase +
      this.layout.canyon.halfWidthWaves.reduce(
        (sum, wave) => sum + wave.amplitude * Math.sin(p * wave.frequency + wave.phase),
        0,
      ) -
      p * this.layout.canyon.halfWidthTaper
    );
  }

  diamondGeometryAt(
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

  elementIsAvailable(element: FloatingElement, forks: DiamondFork[]): boolean {
    const forkIndex = element.placement.params.forkIndex;
    const branch = element.placement.params.branch;
    if (forkIndex === undefined || !branch) return true;
    const fork = forks[forkIndex];
    if (!fork) return false;
    const choice = fork.choice;
    return choice === null || choice === branch;
  }

  private drawTrack(): void {
    const track = this.scene.add.graphics().setDepth(0);
    track
      .fillStyle(0x060913, 1)
      .fillRect(0, 0, this.layout.worldWidth, this.startY + this.layout.startPadding - 20);

    const left: Phaser.Math.Vector2[] = [];
    const right: Phaser.Math.Vector2[] = [];
    for (let progress = 0; progress <= this.layout.trackLength; progress += 24) {
      const y = this.startY - progress;
      const center = this.centerAt(progress);
      const halfWidth = this.halfWidthAt(progress);
      left.push(new Phaser.Math.Vector2(center - halfWidth, y));
      right.push(new Phaser.Math.Vector2(center + halfWidth, y));
    }

    const corridor = [...left, ...right.slice().reverse()];
    track.fillStyle(0x0e1526, 1).fillPoints(corridor, true);
    track.lineStyle(18, 0x111a2f, 1).strokePoints(left, false);
    track.lineStyle(18, 0x111a2f, 1).strokePoints(right, false);
    track.lineStyle(2, CYAN, 0.72).strokePoints(left, false);
    track.lineStyle(2, CYAN, 0.72).strokePoints(right, false);

    for (let progress = 180; progress < this.layout.trackLength; progress += 250) {
      const y = this.startY - progress;
      const center = this.centerAt(progress);
      track.lineStyle(1, CYAN, 0.09).lineBetween(
        center - this.halfWidthAt(progress) + 12,
        y,
        center + this.halfWidthAt(progress) - 12,
        y,
      );
    }

    const finishCenter = this.centerAt(this.layout.trackLength);
    const finishHalf = this.halfWidthAt(this.layout.trackLength) - 4;
    track.lineStyle(8, AMBER, 0.25).lineBetween(
      finishCenter - finishHalf,
      this.layout.finishY,
      finishCenter + finishHalf,
      this.layout.finishY,
    );
    track.lineStyle(2, AMBER, 1).lineBetween(
      finishCenter - finishHalf,
      this.layout.finishY,
      finishCenter + finishHalf,
      this.layout.finishY,
    );

    for (const fork of this.layout.forks) {
      track
        .fillStyle(0x060913, 1)
        .fillRect(0, this.startY - fork.end, this.layout.worldWidth, fork.end - fork.start);
    }
  }

  private createDiamondForks(): DiamondFork[] {
    return this.layout.forks.map((template) => {
      const branches = {
        L: this.drawDiamondBranch(template, 'L'),
        R: this.drawDiamondBranch(template, 'R'),
      };
      const mouthX = this.centerAt(template.commit);
      const mouthY = this.startY - template.commit;
      const seal = this.scene.add.graphics({ x: mouthX, y: mouthY }).setDepth(2).setVisible(false);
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
    const visual = this.scene.add.graphics().setDepth(1);
    const left: Phaser.Math.Vector2[] = [];
    const right: Phaser.Math.Vector2[] = [];

    for (let progress = template.start; progress <= template.end; progress += 10) {
      const geometry = this.diamondGeometryAt(template, branch, progress);
      const y = this.startY - progress;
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
    const progress = template.start - template.signageLead;
    const y = this.startY - progress;
    const center = this.centerAt(progress);
    const safeSign = '▬▬▬';
    const riskSign = `▬  ${Array.from({ length: template.riskPips }, () => '⚠').join(' ')}`;

    for (const branch of ['L', 'R'] as const) {
      const isSafe = branch === template.safeBranch;
      this.scene.add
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

    const commitment = this.scene.add.graphics().setDepth(2);
    const commitCenter = this.centerAt(template.commit);
    const commitY = this.startY - template.commit;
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

  private createBoostGates(): BoostGate[] {
    return this.layout.boostGates.map((definition) => {
      const x = this.centerAt(definition.progress) + definition.offset;
      const y = this.startY - definition.progress;
      const visual = this.scene.add.graphics({ x, y }).setDepth(3);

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

      return { definition, visual, x, y, consumed: false };
    });
  }

  private createFloatingElements(): FloatingElement[] {
    return this.layout.elements.map((placement) => {
      const position = this.floatingElementPosition(placement);
      const visual = this.scene.add.graphics({ x: position.x, y: position.y }).setDepth(3);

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
        const { width, length } = placement.params;
        visual.fillStyle(CYAN, 0.08).fillRoundedRect(-width / 2, -length / 2, width, length, 12);
        visual
          .lineStyle(2, CYAN, 0.62)
          .strokeRoundedRect(-width / 2, -length / 2, width, length, 12);
        for (let y = -length / 2 + 22; y < length / 2; y += 34) {
          visual
            .lineStyle(2, 0x8be9ff, 0.35)
            .lineBetween(-width / 2 + 9, y + 10, width / 2 - 9, y - 10);
        }
      } else {
        visual.fillStyle(AMBER, 0.18).fillCircle(0, 0, 21);
        const diamond = [
          new Phaser.Math.Vector2(0, -15),
          new Phaser.Math.Vector2(15, 0),
          new Phaser.Math.Vector2(0, 15),
          new Phaser.Math.Vector2(-15, 0),
        ];
        visual.fillStyle(NAVY, 1).fillPoints(diamond, true);
        visual.lineStyle(3, AMBER, 1).strokePoints(diamond, true);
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
    const fork = forkIndex === undefined ? undefined : this.layout.forks[forkIndex];
    const geometry =
      fork && branch
        ? this.diamondGeometryAt(fork, branch, placement.progress)
        : { center: this.centerAt(placement.progress), halfWidth: this.halfWidthAt(placement.progress) };

    return {
      x: geometry.center + placement.lane * Math.max(0, geometry.halfWidth - 20),
      y: this.startY - placement.progress,
    };
  }
}

function hasTrackLayout(sector: SectorDef): sector is ClientSectorDef {
  return 'track' in sector && typeof sector.track === 'object' && sector.track !== null;
}

function interpolateCenterline(
  centerline: ReadonlyArray<readonly [x: number, progress: number]>,
  progress: number,
): number {
  const first = centerline[0];
  if (!first || progress <= first[1]) return first?.[0] ?? 0;
  for (let index = 1; index < centerline.length; index += 1) {
    const next = centerline[index];
    const previous = centerline[index - 1];
    if (!next || !previous || progress > next[1]) continue;
    const span = next[1] - previous[1];
    const alpha = span <= 0 ? 0 : (progress - previous[1]) / span;
    return previous[0] + (next[0] - previous[0]) * alpha;
  }
  return centerline.at(-1)?.[0] ?? 0;
}

function trackLayoutFromSector(sector: SectorDef): TrackLayout {
  const submissionRoute: Route = 'L-L';
  const route = sector.routes[submissionRoute];
  const worldWidth = 700;
  const centerAt = (progress: number) => interpolateCenterline(route.centerline, progress);
  const boostGates = route.gatePositions.map(([gateX, progress]) => ({
    progress,
    offset: gateX - centerAt(progress),
    hitboxHalfWidth: 45,
    hitboxHalfHeight: 22,
    pulseBase: 0.82,
    pulseAmount: 0.18,
    pulseRate: 0.007,
    scaleBase: 0.96,
    scaleAmount: 0.05,
  }));
  const elements: FloatingElementPlacement[] = [];
  if (sector.elements.includes('DRIFT_ICE')) {
    elements.push({
      type: 'DRIFT_ICE',
      progress: Math.round(route.pathLength * 0.55),
      lane: 0.38,
      params: { length: 190, width: 76, grip: 1.4 },
    });
  }
  if (sector.elements.includes('DEBRIS_DRIFT')) {
    elements.push({
      type: 'DEBRIS_DRIFT',
      progress: Math.round(route.pathLength * 0.68),
      lane: -0.4,
      params: {
        amplitude: 20,
        phase: (sector.seed % 628) / 100,
        driftRate: 0.9,
        spinRate: 0.55,
        spinAmount: 0.3,
        collisionRadius: 13,
      },
    });
  }

  return {
    worldWidth,
    trackLength: route.pathLength,
    startPadding: 300,
    finishY: 300,
    shipRadius: 10,
    telemetryOriginX: worldWidth / 2,
    submissionRoute,
    canyon: {
      centerline: route.centerline,
      centerWaves: [],
      halfWidthBase: route.halfWidth,
      halfWidthWaves: [],
      halfWidthTaper: 0,
    },
    forks: [],
    boostGates,
    elements,
  };
}

export function routeDefinitionsForTrack(track: TrackLayout): Record<Route, RouteDefinition> {
  const builderlessCenterAt = (progress: number): number => {
    const p = Math.max(0, Math.min(progress / track.trackLength, 1));
    return (
      track.worldWidth / 2 +
      track.canyon.centerWaves.reduce(
        (sum, wave) => sum + wave.amplitude * Math.sin(p * wave.frequency + wave.phase),
        0,
      )
    );
  };
  const routes = {} as Record<Route, RouteDefinition>;
  for (const route of ['L-L', 'L-R', 'R-L', 'R-R'] as const) {
    const choices = route.split('-') as BranchChoice[];
    const centerline: Array<[number, number]> = [];
    for (let progress = 0; progress <= track.trackLength; progress += 100) {
      let x = builderlessCenterAt(progress);
      const forkIndex = track.forks.findIndex((fork) => progress >= fork.start && progress <= fork.end);
      if (forkIndex >= 0) {
        const fork = track.forks[forkIndex];
        const branch = choices[forkIndex];
        if (fork && branch) {
          const t = Math.max(0, Math.min((progress - fork.start) / (fork.end - fork.start), 1));
          const envelope = Math.sin(Math.PI * t);
          const isSafe = branch === fork.safeBranch;
          const side = branch === 'L' ? -1 : 1;
          const offset = isSafe
            ? envelope *
              (fork.safeOffset + fork.safeWiggle * Math.sin(fork.safeWiggleCycles * Math.PI * 2 * t))
            : envelope * fork.riskOffset;
          x += side * offset;
        }
      }
      centerline.push([x, progress]);
    }
    routes[route] = {
      pathLength: track.trackLength,
      parTime: 24,
      gates: track.boostGates.length,
      gatePositions: track.boostGates.map((gate) => [builderlessCenterAt(gate.progress) + gate.offset, gate.progress]),
      halfWidth: 90,
      danger: choices.reduce(
        (sum, choice, index) => {
          const fork = track.forks[index];
          return sum + (fork && choice === fork.safeBranch ? 0 : 1);
        },
        1,
      ),
      centerline,
    };
  }
  return routes;
}
