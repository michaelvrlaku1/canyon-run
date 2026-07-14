import type {
  Landing,
  Route,
  RunSubmission,
  SectorDef,
  TelemetryPoint,
} from '../../shared/api';
import type { BranchChoice } from './trackBuilder';

export type ClientLandingToken = Landing;
export type InputSample = [t: number, steer: number];

type FrameSample = {
  previousTime: number;
  currentTime: number;
  previousX: number;
  currentX: number;
  previousDistance: number;
  currentDistance: number;
  steer: number;
};

type SubmissionMetrics = {
  rawTime: number;
  finishX: number;
  gatesHit: number;
  hullRemaining: number;
  hullMax: number;
  landing: Landing;
  dnf?: boolean;
};

const SAMPLE_INTERVAL = 0.1;
/** Records allocation-light run evidence and assembles the server's current submission contract. */
export class RunTelemetryRecorder {
  landingToken: ClientLandingToken = 'skip';
  telemetry: TelemetryPoint[] = [];
  scrapeEvents: TelemetryPoint[] = [];
  routeSequence: BranchChoice[] = [];
  checkpointSplits: number[] = [];
  inputSamples: InputSample[] = [];

  private nextSampleTime = SAMPLE_INTERVAL;
  private finishTelemetryLength: number | null = null;
  private finishInputLength: number | null = null;

  reset(startX: number): void {
    this.telemetry = [[0, this.quantize(startX), 0]];
    this.scrapeEvents = [];
    this.routeSequence = [];
    this.checkpointSplits = [];
    this.inputSamples = [[0, 0]];
    this.nextSampleTime = SAMPLE_INTERVAL;
    this.finishTelemetryLength = null;
    this.finishInputLength = null;
    this.landingToken = 'skip';
  }

  sampleFrame(frame: FrameSample): void {
    const duration = frame.currentTime - frame.previousTime;
    if (duration <= 0) return;

    while (this.nextSampleTime <= frame.currentTime + Number.EPSILON) {
      const alpha = Math.max(
        0,
        Math.min((this.nextSampleTime - frame.previousTime) / duration, 1),
      );
      const x = frame.previousX + (frame.currentX - frame.previousX) * alpha;
      const distance =
        frame.previousDistance + (frame.currentDistance - frame.previousDistance) * alpha;
      const sampleTime = this.quantize(this.nextSampleTime);
      const priorDistance = this.telemetry.at(-1)?.[2] ?? 0;
      this.telemetry.push([
        sampleTime,
        this.quantize(x),
        Math.max(priorDistance, this.quantize(distance)),
      ]);
      this.inputSamples.push([sampleTime, frame.steer]);
      this.nextSampleTime = this.quantize(this.nextSampleTime + SAMPLE_INTERVAL);
    }
  }

  recordScrape(elapsed: number, x: number, distance: number): void {
    this.scrapeEvents.push([
      this.quantize(elapsed),
      this.quantize(x),
      this.quantize(distance),
    ]);
  }

  recordRoute(index: number, choice: BranchChoice): void {
    this.routeSequence[index] = choice;
  }

  recordCheckpoint(index: number, elapsed: number): void {
    this.checkpointSplits[index] = this.quantize(elapsed);
  }

  beginLanding(rawTime: number, finishX: number, finishDistance: number): void {
    this.ensureFinishSample(rawTime, finishX, finishDistance);
    this.finishTelemetryLength = this.telemetry.length;
    this.finishInputLength = this.inputSamples.length;
  }

  resolveLanding(landing: Landing): void {
    this.landingToken = landing;
    if (landing !== 'skip') return;
    if (this.finishTelemetryLength !== null) this.telemetry.length = this.finishTelemetryLength;
    if (this.finishInputLength !== null) this.inputSamples.length = this.finishInputLength;
  }

  ensureLandingTerminal(elapsed: number, x: number, distance: number): void {
    this.appendInterpolatedTerminal(elapsed, x, distance);
  }

  assemble(sector: SectorDef, metrics: SubmissionMetrics): RunSubmission {
    const routeToken = this.routeSequence.join('-');
    if (!(routeToken in sector.routes)) {
      throw new Error(`Cannot assemble submission for incomplete route: ${routeToken || '(none)'}`);
    }
    const route = routeToken as Route;
    const routeDefinition = sector.routes[route];
    if (!metrics.dnf) {
      this.ensureFinishSample(metrics.rawTime, metrics.finishX, routeDefinition.pathLength);
    }

    return {
      telemetry: this.telemetry.map((point) => [...point]),
      scrapeEvents: this.scrapeEvents.map((point) => [...point]),
      route,
      landing: metrics.landing,
      rawMetrics: {
        rawTime: this.quantize(metrics.rawTime),
        gatesHit: metrics.gatesHit,
        gatesOnChosenRoute: routeDefinition.gates,
        hullRemaining: metrics.hullRemaining,
        hullMax: metrics.hullMax,
        ...(metrics.dnf ? { dnf: true } : {}),
      },
    };
  }

  diagnostics(): {
    landingToken: ClientLandingToken;
    routeSequence: BranchChoice[];
    checkpointSplits: number[];
    inputSamples: InputSample[];
    scrapeEvents: TelemetryPoint[];
  } {
    return {
      landingToken: this.landingToken,
      routeSequence: [...this.routeSequence],
      checkpointSplits: [...this.checkpointSplits],
      inputSamples: this.inputSamples.map((sample) => [...sample]),
      scrapeEvents: this.scrapeEvents.map((point) => [...point]),
    };
  }

  private ensureFinishSample(rawTime: number, finishX: number, finishDistance: number): void {
    const last = this.telemetry.at(-1);
    if (!last || last[2] >= finishDistance - 3) return;
    this.appendInterpolatedTerminal(rawTime, finishX, finishDistance);
  }

  private appendInterpolatedTerminal(elapsed: number, x: number, distance: number): void {
    const last = this.telemetry.at(-1);
    if (!last) return;
    const terminalTime = this.quantize(
      Math.max(this.nextSampleTime, Math.ceil(elapsed / SAMPLE_INTERVAL) * SAMPLE_INTERVAL),
    );
    this.sampleFrame({
      previousTime: last[0],
      currentTime: terminalTime,
      previousX: last[1],
      currentX: x,
      previousDistance: last[2],
      currentDistance: distance,
      steer: 0,
    });
  }

  private quantize(value: number): number {
    return Number(value.toFixed(3));
  }
}
