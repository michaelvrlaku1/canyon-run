import type { RunSubmission, SectorDef } from './types';
import { LANDING } from '../../shared/constants';

export class RunRejected extends Error {}

const MAX_TELEMETRY_SPEED = 600;
const MAX_CONSECUTIVE_SPEED_ANOMALIES = 3;

const finite = (value: number): boolean => Number.isFinite(value);

export function validateAndScore(input: RunSubmission, sector: SectorDef) {
  const metrics = input.rawMetrics;
  const route = sector.routes[input.route];
  if (!route) throw new RunRejected('Invalid route');
  if (!['stick', 'crash', 'skip'].includes(input.landing)) {
    throw new RunRejected('Invalid landing outcome');
  }
  if (
    !finite(metrics.rawTime) ||
    metrics.rawTime <= 0 ||
    !Number.isInteger(metrics.gatesHit) ||
    !Number.isInteger(metrics.hullRemaining) ||
    !Number.isInteger(metrics.hullMax) ||
    metrics.gatesHit < 0 ||
    metrics.gatesHit > route.gates ||
    metrics.hullMax <= 0 ||
    metrics.hullRemaining < 0 ||
    metrics.hullRemaining > metrics.hullMax
  ) {
    throw new RunRejected('Impossible raw metrics');
  }
  if (!Array.isArray(input.telemetry) || input.telemetry.length < 2) {
    throw new RunRejected('Telemetry is missing or incomplete');
  }
  let previousTime = -1;
  let previousX = input.telemetry[0]![1];
  let previousD = input.telemetry[0]![2];
  let consecutiveSpeedAnomalies = 0;
  for (const point of input.telemetry) {
    if (point.length !== 3 || point.some((value) => !finite(value))) {
      throw new RunRejected('Malformed telemetry point');
    }
    const [time, x, distance] = point;
    if (time <= previousTime || time < 0 || distance < previousD - 3) {
      throw new RunRejected('Telemetry order is impossible');
    }
    if (previousTime >= 0) {
      const dt = time - previousTime;
      if (dt < 0.07 || dt > 0.14) throw new RunRejected('Telemetry must be sampled at 10Hz');
      const speed = Math.hypot(x - previousX, distance - previousD) / dt;
      consecutiveSpeedAnomalies = speed > MAX_TELEMETRY_SPEED
        ? consecutiveSpeedAnomalies + 1
        : 0;
      if (consecutiveSpeedAnomalies >= MAX_CONSECUTIVE_SPEED_ANOMALIES) {
        throw new RunRejected('Telemetry speed is impossible');
      }
    }
    previousTime = time;
    previousX = x;
    previousD = distance;
  }
  const finishPoint = input.telemetry.find((point) => point[2] >= route.pathLength - 3);
  if (!metrics.dnf && (!finishPoint || Math.abs(finishPoint[0] - metrics.rawTime) > 0.2)) {
    throw new RunRejected('Telemetry finish crossing does not match raw time');
  }
  if (!metrics.dnf && previousD < route.pathLength * 0.96) {
    throw new RunRejected('Finish distance was not reached');
  }

  if (input.scrapeEvents !== undefined && !Array.isArray(input.scrapeEvents)) {
    throw new RunRejected('Malformed scrape events');
  }
  const scrapeEvents = input.scrapeEvents ?? [];
  for (const event of scrapeEvents) {
    if (!Array.isArray(event) || event.length !== 3 || event.some((value) => !finite(value))) {
      throw new RunRejected('Malformed scrape event');
    }
  }

  const modifier = input.landing === 'stick'
    ? -LANDING.STICK_BONUS_S
    : input.landing === 'crash'
      ? LANDING.CRASH_PENALTY_S
      : 0;
  const finalTime = Number((metrics.rawTime + modifier).toFixed(3));
  const gold = route.parTime * 0.91;
  if (!metrics.dnf && metrics.rawTime < gold * 0.6) {
    throw new RunRejected('Final time is physically impossible');
  }
  if (metrics.dnf) return { finalTime, runScore: 0, medal: null };

  const bronze = route.parTime * 1.26;
  const timeScore = Math.max(0, Math.min(1, (bronze - finalTime) / (bronze - gold))) * 780;
  const boostScore = (metrics.gatesHit / Math.max(1, route.gates)) * 120;
  const hullScore = (metrics.hullRemaining / metrics.hullMax) * 100;
  const runScore = Math.round(timeScore + boostScore + hullScore);
  const medal = finalTime <= gold ? 'gold' : finalTime <= route.parTime * 1.06 ? 'silver' : finalTime <= bronze ? 'bronze' : null;
  return { finalTime, runScore, medal };
}
