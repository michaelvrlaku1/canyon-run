import { keys, type RedisStore } from './redis';
import { mulberry32, xmur3 } from './seed';
import type { Landing, Route, SectorDef, SquadronEntry, TelemetryPoint } from './types';
import { compressTelemetry } from './telemetry';

const ROSTER = [
  { callsign: '◇ ROOKIE-9', tier: 1.3, rule: 'seeded', landing: 'skip' as Landing },
  { callsign: '◇ VESPER', tier: 1.18, rule: 'safe', landing: 'skip' as Landing },
  { callsign: '◇ HALCYON-R', tier: 1.04, rule: 'seeded', landing: 'skip' as Landing },
  { callsign: '◇ NOVA-6', tier: 0.94, rule: 'danger', landing: 'stick' as Landing },
  { callsign: '◇ WRAITH', tier: 0.885, rule: 'seeded', landing: 'stick' as Landing },
] as const;

const routeNames: Route[] = ['L-L', 'L-R', 'R-L', 'R-R'];

function chooseRoute(sector: SectorDef, rule: string, rand: () => number): Route {
  if (rule === 'safe') {
    return routeNames.reduce((best, route) =>
      sector.routes[route].danger < sector.routes[best].danger ? route : best
    );
  }
  if (rule === 'danger') {
    return routeNames.reduce((best, route) =>
      sector.routes[route].danger > sector.routes[best].danger ? route : best
    );
  }
  return routeNames[Math.floor(rand() * routeNames.length)]!;
}

function syntheticTelemetry(
  sector: SectorDef,
  route: Route,
  duration: number,
  skillIndex: number,
  rand: () => number
): TelemetryPoint[] {
  const definition = sector.routes[route];
  const samples = Math.max(2, Math.round(duration * 10));
  const phase = rand() * Math.PI * 2;
  const wobble = 20 - skillIndex * 2;
  const output: TelemetryPoint[] = [];
  for (let index = 0; index <= samples; index += 1) {
    const progress = index / samples;
    const curveModulation = 1 + Math.sin(progress * Math.PI * 6) * (0.035 - skillIndex * 0.004);
    const distance = Math.min(definition.pathLength, definition.pathLength * progress * curveModulation);
    const centerIndex = Math.min(
      definition.centerline.length - 1,
      Math.floor(progress * (definition.centerline.length - 1))
    );
    const x = definition.centerline[centerIndex]![0] + Math.sin(progress * Math.PI * 4 + phase) * wobble;
    output.push([Number((index * 0.1).toFixed(1)), Math.round(x), Math.round(distance)]);
  }
  output[output.length - 1] = [Number(duration.toFixed(1)), output.at(-1)![1], definition.pathLength];
  return output;
}

export function generateSquadron(sector: SectorDef): SquadronEntry[] {
  const rand = mulberry32(xmur3(`SQDN-${sector.date}`));
  return ROSTER.map((phantom, index) => {
    const route = chooseRoute(sector, phantom.rule, rand);
    const jitter = 1 + (rand() * 0.03 - 0.015);
    const finalTime = Number((sector.routes[route].parTime * phantom.tier * jitter).toFixed(3));
    const telemetry = compressTelemetry(syntheticTelemetry(sector, route, finalTime, index, rand));
    return {
      id: `sqdn:${phantom.callsign.replace(/[^A-Z0-9-]/g, '')}`,
      callsign: phantom.callsign,
      isSquadron: true,
      finalTime,
      time_ms: Math.round(finalTime * 1000),
      route,
      landing: phantom.landing,
      date: sector.date,
      telemetry,
      ghostRef: keys.squadronGhost(sector.date, phantom.callsign),
    };
  });
}

export async function storeSquadron(redis: RedisStore, sector: SectorDef, squadron: SquadronEntry[]) {
  await redis.set(keys.squadron(sector.date), JSON.stringify(squadron.map((entry) => ({
    callsign: entry.callsign,
    time_ms: entry.time_ms,
    route: entry.route,
    landing: entry.landing,
    ghostRef: entry.ghostRef,
  }))));
  await Promise.all(
    squadron.map((entry) => redis.set(keys.squadronGhost(sector.date, entry.callsign), JSON.stringify(entry)))
  );
}
