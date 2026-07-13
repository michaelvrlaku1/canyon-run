import { pickSectorCode, pickSectorName } from '../../shared/names';
import type { Route, SectorDef } from './types';

export const utcDate = (now = new Date()): string => now.toISOString().slice(0, 10);

export function xmur3(value: string): number {
  let hash = 1779033703 ^ value.length;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 3432918353);
    hash = (hash << 13) | (hash >>> 19);
  }
  hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

export function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const ELEMENTS = [
  'GRAVITY_WELL',
  'CROSSWIND',
  'DRIFT_ICE',
  'DEBRIS_DRIFT',
  'BLACKOUT',
  'SQUEEZE_STORM',
] as const;
const ROUTES: Route[] = ['L-L', 'L-R', 'R-L', 'R-R'];

function centerline(length: number, rand: () => number): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  const phase = rand() * Math.PI * 2;
  for (let distance = 0; distance <= length; distance += 100) {
    points.push([Math.round(Math.sin(distance / 430 + phase) * 42), distance]);
  }
  return points;
}

export function buildSector(date: string, votedElement?: string): SectorDef {
  const seed = xmur3(`SC-RUN-${date}`);
  const rand = mulberry32(seed);
  const dayNumber = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  const mirrorMonday = weekday === 1 && Math.floor(dayNumber / 7) % 2 === 0;
  const routeDefs = {} as SectorDef['routes'];

  for (const route of ROUTES) {
    const pathLength = Math.round(5800 + rand() * 1400);
    const hazardTax = 1.5 + rand() * 5;
    const parTime = Number((pathLength / 215 + hazardTax).toFixed(3));
    const routeCenterline = centerline(pathLength, rand);
    const gateCount = 2 + Math.floor(rand() * 4);
    routeDefs[route] = {
      pathLength,
      parTime,
      gates: gateCount,
      gatePositions: Array.from({ length: gateCount }, (_, index) => {
        const distance = Math.round(pathLength * (index + 1) / (gateCount + 1));
        const center = routeCenterline[Math.min(routeCenterline.length - 1, Math.round(distance / 100))]![0];
        return [center, distance];
      }),
      halfWidth: 59 + Math.round(rand() * 34),
      danger: 1 + Math.floor(rand() * 3),
      centerline: routeCenterline,
    };
  }

  const selected = new Set<string>();
  if (votedElement && ELEMENTS.includes(votedElement as (typeof ELEMENTS)[number])) {
    selected.add(votedElement);
  }
  while (selected.size < 3) selected.add(ELEMENTS[Math.floor(rand() * ELEMENTS.length)]!);
  const optionA = ELEMENTS[Math.floor(rand() * ELEMENTS.length)]!;
  let optionB = ELEMENTS[Math.floor(rand() * ELEMENTS.length)]!;
  while (optionB === optionA) optionB = ELEMENTS[Math.floor(rand() * ELEMENTS.length)]!;
  if (mirrorMonday) {
    const sunday = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    const source = buildSector(sunday);
    for (const route of ROUTES) {
      routeDefs[route] = {
        ...source.routes[route],
        centerline: source.routes[route].centerline.map(([x, distance]) => [-x, distance]),
        gatePositions: source.routes[route].gatePositions.map(([x, distance]) => [-x, distance]),
      };
    }
  }
  const averagePar = ROUTES.reduce((sum, route) => sum + routeDefs[route].parTime, 0) / ROUTES.length;

  return {
    date,
    seed,
    code: pickSectorCode(rand),
    name: pickSectorName(dayNumber, seed % 64),
    elements: [...selected],
    voteOptions: [optionA, optionB],
    routes: routeDefs,
    medalTimes: {
      gold: Number((averagePar * 0.91).toFixed(3)),
      silver: Number((averagePar * 1.06).toFixed(3)),
      bronze: Number((averagePar * 1.26).toFixed(3)),
    },
    oneHullSunday: weekday === 0,
    mirrorMonday,
  };
}

export function isoWeek(date: string): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + 4 - (value.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(value.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((value.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${value.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
