import type { Route, RouteDefinition } from './api';

type BranchChoice = 'L' | 'R';

type RouteTrack = {
  worldWidth: number;
  trackLength: number;
  telemetryOriginX: number;
  canyon: {
    centerWaves: ReadonlyArray<{ amplitude: number; frequency: number; phase: number }>;
  };
  forks: ReadonlyArray<{
    start: number;
    end: number;
    safeBranch: BranchChoice;
    safeOffset: number;
    riskOffset: number;
    safeWiggle: number;
    safeWiggleCycles: number;
  }>;
  boostGates: ReadonlyArray<{ progress: number; offset: number }>;
};

/** Pure client/server route projection for the authored DIAMOND track. */
export function routeDefinitionsForTrack(track: RouteTrack): Record<Route, RouteDefinition> {
  const centerAt = (progress: number): number => {
    const p = Math.max(0, Math.min(progress / track.trackLength, 1));
    return (
      track.worldWidth / 2 -
      track.telemetryOriginX +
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
      let x = centerAt(progress);
      const forkIndex = track.forks.findIndex(
        (fork) => progress >= fork.start && progress <= fork.end,
      );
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
              (fork.safeOffset +
                fork.safeWiggle * Math.sin(fork.safeWiggleCycles * Math.PI * 2 * t))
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
      gatePositions: track.boostGates.map((gate) => [centerAt(gate.progress) + gate.offset, gate.progress]),
      halfWidth: 90,
      danger: choices.reduce((sum, choice, index) => {
        const fork = track.forks[index];
        return sum + (fork && choice === fork.safeBranch ? 0 : 1);
      }, 1),
      centerline,
    };
  }

  return routes;
}
