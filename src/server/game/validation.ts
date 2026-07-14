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
    !Number.isInteger(metrics.gatesOnChosenRoute) ||
    !Number.isInteger(metrics.hullRemaining) ||
    !Number.isInteger(metrics.hullMax) ||
    metrics.gatesHit < 0 ||
    metrics.gatesOnChosenRoute !== route.gates ||
    metrics.gatesHit > metrics.gatesOnChosenRoute ||
    metrics.hullMax !== (sector.oneHullSunday ? 1 : 3) ||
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

  const gateHits = route.gatePositions.filter(([gateX, gateD]) =>
    input.telemetry.some(([, x, distance]) => Math.abs(distance - gateD) <= 30 && Math.abs(x - gateX) <= 55)
  ).length;
  if (gateHits !== metrics.gatesHit) throw new RunRejected('Gate count does not match telemetry');

  if (input.scrapeEvents !== undefined && !Array.isArray(input.scrapeEvents)) {
    throw new RunRejected('Malformed scrape events');
  }
  const scrapeEvents = input.scrapeEvents ?? [];
  if (scrapeEvents.length > metrics.hullMax) {
    throw new RunRejected('Scrape event count is impossible');
  }
  let previousScrapeTime = -Infinity;
  for (const event of scrapeEvents) {
    if (!Array.isArray(event) || event.length !== 3 || event.some((value) => !finite(value))) {
      throw new RunRejected('Malformed scrape event');
    }
    const [time, , distance] = event;
    const hasNearbyTelemetry = input.telemetry.some(
      ([sampleTime, , sampleDistance]) =>
        Math.abs(sampleTime - time) <= 0.15 && Math.abs(sampleDistance - distance) <= 65,
    );
    if (
      time < 0 ||
      time - previousScrapeTime < 0.75 ||
      distance < 0 ||
      distance > route.pathLength ||
      !hasNearbyTelemetry
    ) {
      throw new RunRejected('Scrape event is impossible');
    }
    previousScrapeTime = time;
  }
  const recomputedHull = Math.max(0, metrics.hullMax - scrapeEvents.length);
  if (recomputedHull !== metrics.hullRemaining) throw new RunRejected('Hull count does not match telemetry');

  const postFinish = input.telemetry.filter(([time]) => time > metrics.rawTime + 0.05);
  if (input.landing === 'stick') {
    if (postFinish.length < 2 || previousTime > metrics.rawTime + LANDING.WINDOW_S + 0.05 || previousD > route.pathLength + 260) {
      throw new RunRejected('Landing telemetry cannot prove a stick');
    }
    const a = input.telemetry.at(-2)!;
    const b = input.telemetry.at(-1)!;
    if (Math.hypot(b[1] - a[1], b[2] - a[2]) / (b[0] - a[0]) >= LANDING.STICK_MAX_SPEED) {
      throw new RunRejected('Landing stop speed is too high');
    }
  } else if (input.landing === 'crash') {
    const hardContact = postFinish.some((point, index) => {
      const prior = index === 0 ? finishPoint! : postFinish[index - 1]!;
      return Math.hypot(point[1] - prior[1], point[2] - prior[2]) / (point[0] - prior[0]) > LANDING.CRASH_MIN_SPEED;
    });
    if (!hardContact) throw new RunRejected('Landing telemetry cannot prove hard contact');
  } else if (postFinish.length > 1) {
    throw new RunRejected('Fly-by telemetry is inconsistent');
  }

  const modifier = input.landing === 'stick'
    ? -LANDING.STICK_BONUS_S
    : input.landing === 'crash'
      ? LANDING.CRASH_PENALTY_S
      : 0;
  const finalTime = Number((metrics.rawTime + modifier).toFixed(3));
  const gold = route.parTime * 0.91;
  if (!metrics.dnf && finalTime < gold * 0.6) {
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
