export type Landing = 'stick' | 'crash' | 'skip';
export type Route = 'L-L' | 'L-R' | 'R-L' | 'R-R';
export type TelemetryPoint = [t: number, x: number, d: number];

export type RunSubmission = {
  telemetry: TelemetryPoint[];
  route: Route;
  landing: Landing;
  rawMetrics: {
    rawTime: number;
    gatesHit: number;
    gatesOnChosenRoute: number;
    hullRemaining: number;
    hullMax: number;
    dnf?: boolean;
  };
};

export type RouteDefinition = {
  pathLength: number;
  parTime: number;
  gates: number;
  gatePositions: Array<[x: number, d: number]>;
  halfWidth: number;
  danger: number;
  centerline: Array<[x: number, d: number]>;
};

export type SectorDef = {
  date: string;
  seed: number;
  code: string;
  name: string;
  elements: string[];
  voteOptions: [string, string];
  routes: Record<Route, RouteDefinition>;
  medalTimes: { gold: number; silver: number; bronze: number };
  oneHullSunday: boolean;
  mirrorMonday: boolean;
};

export type Ghost = {
  telemetry: TelemetryPoint[] | string;
  finalTime: number;
  route: Route;
  landing: Landing;
  callsign: string;
  date: string;
};

export type SquadronEntry = Ghost & {
  id: string;
  ghostRef: string;
  isSquadron: true;
  time_ms: number;
};

export type AuthUser = { id: string; username: string };
