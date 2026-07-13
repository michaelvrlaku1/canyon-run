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
  routeSequence: BranchChoice[] = [];
  checkpointSplits: number[] = [];
  inputSamples: InputSample[] = [];

  private nextSampleTime = SAMPLE_INTERVAL;
  private pendingXOverride: number | null = null;
  private finishTelemetryLength: number | null = null;
  private finishInputLength: number | null = null;

  reset(startX: number): void {
    this.telemetry = [[0, this.quantize(startX), 0]];
    this.routeSequence = [];
    this.checkpointSplits = [];
    this.inputSamples = [[0, 0]];
    this.nextSampleTime = SAMPLE_INTERVAL;
    this.pendingXOverride = null;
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
      const sampledX = this.pendingXOverride ?? x;
      this.telemetry.push([
        sampleTime,
        this.quantize(sampledX),
        Math.max(priorDistance, this.quantize(distance)),
      ]);
      this.inputSamples.push([sampleTime, frame.steer]);
      this.pendingXOverride = null;
      this.nextSampleTime = this.quantize(this.nextSampleTime + SAMPLE_INTERVAL);
    }
  }

  markScrape(contactX: number): void {
    this.pendingXOverride = contactX;
  }

  flushTerminal(elapsed: number, x: number, distance: number): void {
    if (this.pendingXOverride === null) return;
    const last = this.telemetry.at(-1);
    if (!last) return;
    const sampleTime = Math.max(elapsed, last[0] + SAMPLE_INTERVAL);
    this.telemetry.push([
      this.quantize(sampleTime),
      this.quantize(this.pendingXOverride ?? x),
      Math.max(last[2], this.quantize(distance)),
    ]);
    this.inputSamples.push([this.quantize(sampleTime), 0]);
    this.pendingXOverride = null;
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
    const last = this.telemetry.at(-1);
    if (!last) return;
    const sampleTime = Math.max(elapsed, last[0] + SAMPLE_INTERVAL);
    this.telemetry.push([
      this.quantize(sampleTime),
      this.quantize(x),
      Math.max(last[2], this.quantize(distance)),
    ]);
    this.inputSamples.push([this.quantize(sampleTime), 0]);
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
  } {
    return {
      landingToken: this.landingToken,
      routeSequence: [...this.routeSequence],
      checkpointSplits: [...this.checkpointSplits],
      inputSamples: this.inputSamples.map((sample) => [...sample]),
    };
  }

  private ensureFinishSample(rawTime: number, finishX: number, finishDistance: number): void {
    const last = this.telemetry.at(-1);
    if (!last || last[2] >= finishDistance - 3) return;
    const sampleTime = rawTime - last[0] >= 0.07 ? rawTime : last[0] + SAMPLE_INTERVAL;
    this.telemetry.push([
      this.quantize(sampleTime),
      this.quantize(finishX),
      this.quantize(finishDistance),
    ]);
  }

  private quantize(value: number): number {
    return Number(value.toFixed(3));
  }
}
