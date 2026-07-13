import type { Route, SectorDef } from './api';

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

export const LOCAL_TEST_TRACK = {
  worldWidth: 700,
  trackLength: 5200,
  startPadding: 300,
  finishY: 300,
  shipRadius: 10,
  telemetryOriginX: 350,
  submissionRoute: 'L-L',
  canyon: {
    centerWaves: [
      { amplitude: 108, frequency: 12.5, phase: 0.35 },
      { amplitude: 54, frequency: 28.2, phase: 2.1 },
      { amplitude: 20, frequency: 55.4, phase: 0.8 },
    ],
    halfWidthBase: 102,
    halfWidthWaves: [
      { amplitude: 13, frequency: 19, phase: 1.2 },
      { amplitude: 8, frequency: 41, phase: 0.3 },
    ],
    halfWidthTaper: 9,
  },
  forks: [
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
      signageLead: 105,
      sealOffset: 38,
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
      signageLead: 105,
      sealOffset: 38,
    },
  ],
  boostGates: [
    {
      progress: 900,
      offset: 0,
      hitboxHalfWidth: 45,
      hitboxHalfHeight: 22,
      pulseBase: 0.82,
      pulseAmount: 0.18,
      pulseRate: 0.007,
      scaleBase: 0.96,
      scaleAmount: 0.05,
    },
    {
      progress: 2050,
      offset: 48,
      hitboxHalfWidth: 45,
      hitboxHalfHeight: 22,
      pulseBase: 0.82,
      pulseAmount: 0.18,
      pulseRate: 0.007,
      scaleBase: 0.96,
      scaleAmount: 0.05,
    },
    {
      progress: 3260,
      offset: -24,
      hitboxHalfWidth: 45,
      hitboxHalfHeight: 22,
      pulseBase: 0.82,
      pulseAmount: 0.18,
      pulseRate: 0.007,
      scaleBase: 0.96,
      scaleAmount: 0.05,
    },
    {
      progress: 4380,
      offset: 0,
      hitboxHalfWidth: 45,
      hitboxHalfHeight: 22,
      pulseBase: 0.82,
      pulseAmount: 0.18,
      pulseRate: 0.007,
      scaleBase: 0.96,
      scaleAmount: 0.05,
    },
  ],
  elements: [
    {
      type: 'DEBRIS_DRIFT',
      progress: 650,
      lane: -0.35,
      params: {
        amplitude: 18,
        phase: 0.4,
        driftRate: 0.9,
        spinRate: 0.55,
        spinAmount: 0.3,
        collisionRadius: 13,
      },
    },
    {
      type: 'DEBRIS_DRIFT',
      progress: 2300,
      lane: 0.42,
      params: {
        amplitude: 22,
        phase: 2.1,
        driftRate: 0.9,
        spinRate: 0.55,
        spinAmount: 0.3,
        collisionRadius: 13,
      },
    },
    {
      type: 'DRIFT_ICE',
      progress: 2800,
      lane: 0.38,
      params: { length: 190, width: 76, grip: 1.4 },
    },
    {
      type: 'DEBRIS_DRIFT',
      progress: 3900,
      lane: 0.15,
      params: {
        amplitude: 14,
        phase: 4.2,
        driftRate: 0.9,
        spinRate: 0.55,
        spinAmount: 0.3,
        collisionRadius: 13,
        forkIndex: 1,
        branch: 'L',
      },
    },
    {
      type: 'DEBRIS_DRIFT',
      progress: 4550,
      lane: -0.4,
      params: {
        amplitude: 20,
        phase: 5.5,
        driftRate: 0.9,
        spinRate: 0.55,
        spinAmount: 0.3,
        collisionRadius: 13,
      },
    },
    {
      type: 'HULL_REPAIR',
      progress: 1600,
      lane: 0,
      params: {
        collisionRadius: 17,
        pulseBase: 0.96,
        pulseAmount: 0.08,
        pulseRate: 5,
        forkIndex: 0,
        branch: 'L',
      },
    },
    {
      type: 'HULL_REPAIR',
      progress: 2580,
      lane: -0.72,
      params: { collisionRadius: 17, pulseBase: 0.96, pulseAmount: 0.08, pulseRate: 5 },
    },
    {
      type: 'HULL_REPAIR',
      progress: 3120,
      lane: -0.4,
      params: { collisionRadius: 17, pulseBase: 0.96, pulseAmount: 0.08, pulseRate: 5 },
    },
    {
      type: 'HULL_REPAIR',
      progress: 4860,
      lane: 0.58,
      params: { collisionRadius: 17, pulseBase: 0.96, pulseAmount: 0.08, pulseRate: 5 },
    },
  ],
} as const satisfies TrackLayout;

const oppositeBranch = (branch: BranchChoice): BranchChoice => (branch === 'L' ? 'R' : 'L');

function mirroredTrack(): TrackLayout {
  return {
    ...LOCAL_TEST_TRACK,
    canyon: {
      ...LOCAL_TEST_TRACK.canyon,
      centerWaves: LOCAL_TEST_TRACK.canyon.centerWaves.map((wave) => ({
        ...wave,
        amplitude: -wave.amplitude,
      })),
    },
    forks: LOCAL_TEST_TRACK.forks.map((fork) => ({
      ...fork,
      safeBranch: oppositeBranch(fork.safeBranch),
    })),
    boostGates: LOCAL_TEST_TRACK.boostGates.map((gate) => ({ ...gate, offset: -gate.offset })),
    elements: LOCAL_TEST_TRACK.elements.map((element) => ({
      ...element,
      lane: -element.lane,
      params: {
        ...element.params,
        ...('amplitude' in element.params ? { amplitude: -element.params.amplitude } : {}),
        ...('branch' in element.params && element.params.branch
          ? { branch: oppositeBranch(element.params.branch) }
          : {}),
      },
    })) as TrackLayout['elements'],
  };
}

/** Selects the authored daily layout deterministically. There is one variant today. */
export function authoredTrackForSector(
  sector: Pick<SectorDef, 'seed' | 'mirrorMonday'>,
): TrackLayout {
  const variants: readonly TrackLayout[] = [LOCAL_TEST_TRACK];
  const selected = variants[Math.abs(sector.seed) % variants.length] ?? LOCAL_TEST_TRACK;
  return sector.mirrorMonday ? mirroredTrack() : selected;
}
