/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-floating-promises */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createApi } from '../routes/api';
import { keys } from '../game/redis';
import type { Route, RunSubmission, SectorDef, TelemetryPoint } from '../game/types';
import { MemoryRedis } from './memory-redis';

const NOW = new Date('2026-07-13T12:00:00.000Z');
const USER = { id: 't2_alfa', username: 'ALFA' };

function setup(now = NOW, redis = new MemoryRedis()) {
  const app = createApi({ redis, auth: () => USER, now: () => now });
  return { app, redis };
}

function routeXAt(definition: SectorDef['routes'][Route], distance: number): number {
  const index = Math.min(definition.centerline.length - 2, Math.floor(distance / 100));
  const start = definition.centerline[Math.max(0, index)]!;
  const end = definition.centerline[Math.max(1, index + 1)]!;
  const span = end[1] - start[1];
  const alpha = span <= 0 ? 0 : (distance - start[1]) / span;
  return start[0] + (end[0] - start[0]) * alpha;
}

async function json(response: Response) {
  const body = await response.json();
  assert.ok(body && typeof body === 'object');
  return body as Record<string, any>;
}

function telemetryFor(sector: SectorDef, forged = false, route: Route = 'L-L'): RunSubmission {
  const definition = sector.routes[route];
  const rawTime = forged ? 5 : Math.ceil(definition.parTime * 10) / 10;
  const samples = Math.round(rawTime * 10);
  return {
    route,
    landing: 'skip',
    telemetry: Array.from({ length: samples + 1 }, (_, index) => {
      const distance = Math.round((definition.pathLength * index) / samples);
      return [index / 10, routeXAt(definition, distance), distance];
    }),
    rawMetrics: {
      rawTime,
      gatesHit: definition.gates,
      gatesOnChosenRoute: definition.gates,
      hullRemaining: 3,
      hullMax: 3,
    },
  };
}

function timedTelemetryFor(sector: SectorDef, rawTime: number, route: Route = 'L-L'): RunSubmission {
  const submission = telemetryFor(sector, false, route);
  const definition = sector.routes[route];
  const samples = Math.round(rawTime * 10);
  submission.rawMetrics.rawTime = rawTime;
  submission.telemetry = Array.from({ length: samples + 1 }, (_, index) => {
    const distance = Math.round((definition.pathLength * index) / samples);
    return [index / 10, routeXAt(definition, distance), distance];
  });
  return submission;
}

function realisticTelemetryFor(sector: SectorDef, scrapeCount = 0): RunSubmission {
  const route = 'L-L';
  const definition = sector.routes[route];
  const telemetry: TelemetryPoint[] = [[0, routeXAt(definition, 0), 0]];
  let distance = 0;
  let sample = 0;
  while (distance < definition.pathLength) {
    sample += 1;
    const speed = sample >= 20 && sample <= 24 ? 405 : 255;
    distance = Math.min(definition.pathLength, distance + speed / 10);
    telemetry.push([sample / 10, routeXAt(definition, distance), distance]);
  }

  const contactIndexes = Array.from({ length: scrapeCount }, (_, index) => 60 + index * 30);
  const contactOffset = definition.halfWidth - 10;
  for (const contactIndex of contactIndexes) {
    const offsets = [0.25, 0.5, 0.75, 1, 0.75, 0.5, 0.25];
    offsets.forEach((ratio, offsetIndex) => {
      const pointIndex = contactIndex - 3 + offsetIndex;
      const point = telemetry[pointIndex];
      if (!point) return;
      telemetry[pointIndex] = [point[0], point[1] + contactOffset * ratio, point[2]];
    });
  }

  const scrapeEvents = contactIndexes.map((index) => telemetry[index]!).filter(Boolean);
  return {
    route,
    landing: 'skip',
    telemetry,
    scrapeEvents,
    rawMetrics: {
      rawTime: telemetry.at(-1)![0],
      gatesHit: definition.gates,
      gatesOnChosenRoute: definition.gates,
      hullRemaining: 3 - scrapeEvents.length,
      hullMax: 3,
    },
  };
}

function peakTelemetrySpeed(telemetry: TelemetryPoint[]): number {
  return telemetry.slice(1).reduce((peak, point, index) => {
    const prior = telemetry[index]!;
    const speed = Math.hypot(point[1] - prior[1], point[2] - prior[2]) / (point[0] - prior[0]);
    return Math.max(peak, speed);
  }, 0);
}

describe('Canyon Run API integration', () => {
  test('GET /daily returns deterministic cached sector and five phantoms', async () => {
    const { app, redis } = setup();
    const first = await json(await app.request('/daily'));
    const second = await json(await app.request('/daily'));
    assert.equal(first.date, '2026-07-13');
    assert.deepEqual(first.sectorDef, second.sectorDef);
    assert.equal(first.squadron.length, 5);
    assert.ok(redis.strings.has(keys.sector('2026-07-13')));
  });

  test('POST /submit-run recomputes score and locks First Run', async () => {
    const { app, redis } = setup();
    const daily = await json(await app.request('/daily'));
    const submission = telemetryFor(daily.sectorDef as SectorDef);
    const first = await json(await app.request('/submit-run', { method: 'POST', body: JSON.stringify(submission), headers: { 'content-type': 'application/json' } }));
    const second = await json(await app.request('/submit-run', { method: 'POST', body: JSON.stringify(submission), headers: { 'content-type': 'application/json' } }));
    assert.equal(first.isFirstRun, true);
    assert.equal(second.isFirstRun, false);
    assert.equal(redis.zsets.get(keys.leaderboard('2026-07-13', 'first'))?.size, 1);
  });

  test('POST /submit-run returns Landing tokens with exact stick/crash modifiers', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    const sector = daily.sectorDef as SectorDef;
    const definition = sector.routes['L-L'];

    const stick = telemetryFor(sector);
    stick.landing = 'stick';
    const stickX = stick.telemetry.at(-1)![1];
    stick.telemetry.push(
      [stick.rawMetrics.rawTime + 0.1, stickX, definition.pathLength + 1],
      [stick.rawMetrics.rawTime + 0.2, stickX, definition.pathLength + 2],
    );
    const stickResponse = await json(await app.request('/submit-run', {
      method: 'POST',
      body: JSON.stringify(stick),
      headers: { 'content-type': 'application/json' },
    }));
    assert.equal(stickResponse.landing, 'stick');
    assert.equal(stickResponse.finalTime, stick.rawMetrics.rawTime - 2.5);

    const crash = telemetryFor(sector);
    crash.landing = 'crash';
    crash.telemetry.push([
      crash.rawMetrics.rawTime + 0.1,
      crash.telemetry.at(-1)![1],
      definition.pathLength + 10,
    ]);
    const crashResponse = await json(await app.request('/submit-run', {
      method: 'POST',
      body: JSON.stringify(crash),
      headers: { 'content-type': 'application/json' },
    }));
    assert.equal(crashResponse.landing, 'crash');
    assert.equal(crashResponse.finalTime, crash.rawMetrics.rawTime + 3);
  });

  test('POST /submit-run rejects a forged impossible time', async () => {
    const { app, redis } = setup();
    const daily = await json(await app.request('/daily'));
    const response = await app.request('/submit-run', { method: 'POST', body: JSON.stringify(telemetryFor(daily.sectorDef as SectorDef, true)), headers: { 'content-type': 'application/json' } });
    assert.equal(response.status, 400);
    assert.match(String((await json(response)).message), /impossible/i);
    assert.equal(redis.zsets.get(keys.leaderboard('2026-07-13', 'best')), undefined);
    assert.equal((await redis.hGetAll(keys.userDay(USER.id, '2026-07-13'))).runs, undefined);
  });

  test('POST /submit-run rejects telemetry tampered with an impossible position jump', async () => {
    const { app, redis } = setup();
    const daily = await json(await app.request('/daily'));
    const submission = telemetryFor(daily.sectorDef as SectorDef);
    const tamperedIndex = Math.floor(submission.telemetry.length / 2);
    for (let index = 0; index < 3; index += 1) {
      const point = submission.telemetry[tamperedIndex + index]!;
      submission.telemetry[tamperedIndex + index] = [
        point[0],
        point[1] + 1_000 * (index + 1),
        point[2],
      ];
    }

    const response = await app.request('/submit-run', {
      method: 'POST',
      body: JSON.stringify(submission),
      headers: { 'content-type': 'application/json' },
    });

    assert.equal(response.status, 400);
    assert.match(String((await json(response)).message), /telemetry speed is impossible/i);
    assert.equal(redis.zsets.get(keys.leaderboard('2026-07-13', 'best')), undefined);
  });

  test('POST /submit-run tolerates one isolated telemetry outlier', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    const submission = telemetryFor(daily.sectorDef as SectorDef);
    const outlierIndex = Math.floor(submission.telemetry.length / 2);
    const point = submission.telemetry[outlierIndex]!;
    submission.telemetry[outlierIndex] = [point[0], point[1] + 100, point[2]];

    const response = await app.request('/submit-run', {
      method: 'POST',
      body: JSON.stringify(submission),
      headers: { 'content-type': 'application/json' },
    });
    assert.equal(response.status, 200);
  });

  test('POST /submit-run accepts a legitimate boost surge and records it on the leaderboard', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    const submission = realisticTelemetryFor(daily.sectorDef as SectorDef);
    const peakSpeed = peakTelemetrySpeed(submission.telemetry);
    assert.ok(peakSpeed >= 405 && peakSpeed < 430, `expected a legitimate boost peak, got ${peakSpeed}`);

    const response = await app.request('/submit-run', {
      method: 'POST',
      body: JSON.stringify(submission),
      headers: { 'content-type': 'application/json' },
    });
    assert.equal(response.status, 200);
    const result = await json(response);
    const leaderboard = await json(await app.request('/leaderboard?board=first'));
    assert.equal(leaderboard.ownRow.time, result.finalTime);
  });

  test('POST /submit-run accepts a wall scrape and records it on the leaderboard', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    const submission = realisticTelemetryFor(daily.sectorDef as SectorDef, 1);

    const response = await app.request('/submit-run', {
      method: 'POST',
      body: JSON.stringify(submission),
      headers: { 'content-type': 'application/json' },
    });
    assert.equal(response.status, 200);
    const result = await json(response);
    const leaderboard = await json(await app.request('/leaderboard?board=first'));
    assert.equal(leaderboard.ownRow.time, result.finalTime);
  });

  test('POST /submit-run accepts multiple wall scrapes', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    const submission = realisticTelemetryFor(daily.sectorDef as SectorDef, 2);

    const response = await app.request('/submit-run', {
      method: 'POST',
      body: JSON.stringify(submission),
      headers: { 'content-type': 'application/json' },
    });
    assert.equal(response.status, 200);
  });

  test('POST /submit-run accepts zero, one, or every optional boost gate', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    const sector = daily.sectorDef as SectorDef;

    for (const gatesHit of [0, 1, sector.routes['L-L'].gates]) {
      const submission = telemetryFor(sector);
      submission.rawMetrics.gatesHit = gatesHit;
      const response = await app.request('/submit-run', {
        method: 'POST',
        body: JSON.stringify(submission),
        headers: { 'content-type': 'application/json' },
      });
      assert.equal(response.status, 200, `expected ${gatesHit} optional gates to be accepted`);
    }
  });

  test('POST /submit-run rejects only a gate count above the route maximum', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    const sector = daily.sectorDef as SectorDef;
    const submission = telemetryFor(sector);
    submission.rawMetrics.gatesHit = sector.routes['L-L'].gates + 1;

    const response = await app.request('/submit-run', {
      method: 'POST',
      body: JSON.stringify(submission),
      headers: { 'content-type': 'application/json' },
    });
    assert.equal(response.status, 400);
  });

  test('POST /submit-run accepts more lifetime scrapes than hullMax after repairs', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    const submission = realisticTelemetryFor(daily.sectorDef as SectorDef, 4);
    submission.rawMetrics.hullRemaining = 2;

    const response = await app.request('/submit-run', {
      method: 'POST',
      body: JSON.stringify(submission),
      headers: { 'content-type': 'application/json' },
    });
    assert.equal(response.status, 200);
  });

  test('POST /submit-run accepts an excellent raw time with the stick bonus', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    const sector = daily.sectorDef as SectorDef;
    const submission = timedTelemetryFor(sector, 14.7);
    const definition = sector.routes[submission.route];
    const finishX = submission.telemetry.at(-1)![1];
    submission.landing = 'stick';
    submission.telemetry.push(
      [14.8, finishX, definition.pathLength + 1],
      [14.9, finishX, definition.pathLength + 2],
    );

    const response = await app.request('/submit-run', {
      method: 'POST',
      body: JSON.stringify(submission),
      headers: { 'content-type': 'application/json' },
    });
    assert.equal(response.status, 200);
    assert.equal((await json(response)).finalTime, 12.2);
  });

  test('POST /submit-run accepts the client crash token without re-deriving impact speed', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    const submission = telemetryFor(daily.sectorDef as SectorDef);
    submission.landing = 'crash';

    const response = await app.request('/submit-run', {
      method: 'POST',
      body: JSON.stringify(submission),
      headers: { 'content-type': 'application/json' },
    });
    assert.equal(response.status, 200);
  });

  test('POST /submit-run accepts every authored route', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    const sector = daily.sectorDef as SectorDef;

    for (const route of ['L-L', 'L-R', 'R-L', 'R-R'] as const) {
      const response = await app.request('/submit-run', {
        method: 'POST',
        body: JSON.stringify(telemetryFor(sector, false, route)),
        headers: { 'content-type': 'application/json' },
      });
      assert.equal(response.status, 200, `expected route ${route} to be accepted`);
    }
  });

  test('POST /submit-run accepts 41 consecutive legitimate runs in one UTC day', async () => {
    const { app, redis } = setup();
    const daily = await json(await app.request('/daily'));
    const submission = telemetryFor(daily.sectorDef as SectorDef);

    for (let run = 1; run <= 41; run += 1) {
      const response = await app.request('/submit-run', {
        method: 'POST',
        body: JSON.stringify(submission),
        headers: { 'content-type': 'application/json' },
      });
      assert.equal(response.status, 200, `expected legitimate run ${run} to succeed`);
    }

    assert.equal((await redis.hGetAll(keys.userDay(USER.id, '2026-07-13'))).runs, '41');
  });

  test('POST /ghost/export and GET /ghost/:code round-trip a PB ghost', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    await app.request('/submit-run', { method: 'POST', body: JSON.stringify(telemetryFor(daily.sectorDef as SectorDef)), headers: { 'content-type': 'application/json' } });
    const exported = await json(await app.request('/ghost/export', { method: 'POST' }));
    assert.match(exported.code, /^SC-RUN:260713-[0-9A-Z]{6}$/);
    const retrieved = await app.request(`/ghost/${encodeURIComponent(exported.code)}`);
    assert.equal(retrieved.status, 200);
    assert.equal((await json(retrieved)).callsign, 'ALFA');
  });

  test('POST /ghost/claim grants a bonus only once per code', async () => {
    const { app, redis } = setup();
    const daily = await json(await app.request('/daily'));
    const run = telemetryFor(daily.sectorDef as SectorDef);
    await app.request('/submit-run', { method: 'POST', body: JSON.stringify(run), headers: { 'content-type': 'application/json' } });
    const code = 'SC-RUN:260713-ABC123';
    await redis.set(keys.ghost(code), JSON.stringify({ telemetry: run.telemetry, finalTime: run.rawMetrics.rawTime + 1, route: run.route, landing: run.landing, callsign: 'TARGET', date: '2026-07-13' }));
    const request = () => app.request('/ghost/claim', { method: 'POST', body: JSON.stringify({ code }), headers: { 'content-type': 'application/json' } });
    assert.equal((await json(await request())).bonusGranted, true);
    assert.equal((await json(await request())).bonusGranted, false);
  });

  test('POST /vote accepts exactly one vote and updates tally', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    await app.request('/submit-run', { method: 'POST', body: JSON.stringify(telemetryFor(daily.sectorDef as SectorDef)), headers: { 'content-type': 'application/json' } });
    const option = (daily.sectorDef as SectorDef).voteOptions[0];
    const first = await app.request('/vote', { method: 'POST', body: JSON.stringify({ option }), headers: { 'content-type': 'application/json' } });
    assert.equal(first.status, 200);
    assert.equal((await json(first)).tally.countA, '1');
    assert.equal((await app.request('/vote', { method: 'POST', body: JSON.stringify({ option }), headers: { 'content-type': 'application/json' } })).status, 400);
  });

  test('POST /registry writes an eligible First Wave entry', async () => {
    const { app, redis } = setup();
    await redis.hSet(keys.profile(USER.id), { callsign: 'ALFA', cumulativeCAI: '2500', rank: 'Lieutenant', streak: '3', lastPlayedDate: '2026-07-13', firstWave: 'true', registeredCallsign: '', pbGhostRef: '', createdAt: NOW.toISOString(), rivalsDefeated: '0' });
    const response = await app.request('/registry', { method: 'POST', body: JSON.stringify({ callsign: 'ALFA_1' }), headers: { 'content-type': 'application/json' } });
    assert.equal(response.status, 200);
    assert.equal((await json(response)).registryNumber, 1);
  });

  test('GET /leaderboard returns humans plus squadron only on BEST TIME', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    await app.request('/submit-run', { method: 'POST', body: JSON.stringify(telemetryFor(daily.sectorDef as SectorDef)), headers: { 'content-type': 'application/json' } });
    const best = await json(await app.request('/leaderboard?board=best'));
    const first = await json(await app.request('/leaderboard?board=first'));
    assert.equal(best.rows.filter((row: any) => row.isSquadron).length, 5);
    assert.equal(first.rows.some((row: any) => row.isSquadron), false);
  });

  test('auth middleware rejects unauthenticated access', async () => {
    const redis = new MemoryRedis();
    const app = createApi({ redis, auth: () => undefined, now: () => NOW });
    assert.equal((await app.request('/daily')).status, 401);
  });

  test('Phantom Squadron times obey tier jitter and ghosts stay at or below 2.5KB', async () => {
    const { app } = setup();
    const daily = await json(await app.request('/daily'));
    const sector = daily.sectorDef as SectorDef;
    const tiers = [1.3, 1.18, 1.04, 0.94, 0.885];
    for (const [index, phantom] of daily.squadron.entries()) {
      const ratio = (phantom.time_ms / 1000) / sector.routes[phantom.route as keyof typeof sector.routes].parTime / tiers[index]!;
      const stored = await json(await app.request(`/ghost/${encodeURIComponent(phantom.ghostRef)}`));
      assert.ok(Math.abs(ratio - 1) <= 0.0151);
      assert.equal(typeof stored.telemetry, 'string');
      assert.ok(Buffer.byteLength(stored.telemetry) <= 2500, `${phantom.callsign} ghost was ${Buffer.byteLength(stored.telemetry)} bytes`);
    }
  });

  test('Tomorrow Vote winner is injected into the next UTC SectorDef', async () => {
    const redis = new MemoryRedis();
    const today = setup(NOW, redis);
    const daily = await json(await today.app.request('/daily'));
    const winner = (daily.sectorDef as SectorDef).voteOptions[1];
    await today.app.request('/submit-run', { method: 'POST', body: JSON.stringify(telemetryFor(daily.sectorDef as SectorDef)), headers: { 'content-type': 'application/json' } });
    await today.app.request('/vote', { method: 'POST', body: JSON.stringify({ option: winner }), headers: { 'content-type': 'application/json' } });
    const tomorrow = setup(new Date('2026-07-14T00:00:01.000Z'), redis);
    const nextDaily = await json(await tomorrow.app.request('/daily'));
    assert.ok((nextDaily.sectorDef as SectorDef).elements.includes(winner));
  });

  test('Rivalry Bonus stops at the server-side cap of eight per day', async () => {
    const { app, redis } = setup();
    const daily = await json(await app.request('/daily'));
    const sector = daily.sectorDef as SectorDef;
    const firstRun = telemetryFor(sector);
    await app.request('/submit-run', { method: 'POST', body: JSON.stringify(firstRun), headers: { 'content-type': 'application/json' } });
    const dayKey = keys.userDay(USER.id, '2026-07-13');
    const wraith = daily.squadron[4];
    const wraithId = 'sqdn:WRAITH';
    const wraithTime = wraith.time_ms / 1000;
    await redis.hSet(dayKey, { nemesisId: wraithId, rivalsDownToday: '7' });
    const faster = telemetryFor(sector);
    faster.rawMetrics.rawTime = Math.floor((wraithTime - 0.5) * 10) / 10;
    const samples = Math.round(faster.rawMetrics.rawTime * 10);
    faster.telemetry = Array.from({ length: samples + 1 }, (_, index) => {
      const distance = Math.round((sector.routes['L-L'].pathLength * index) / samples);
      const x = routeXAt(sector.routes['L-L'], distance);
      return [index / 10, x, distance];
    });
    const eighth = await json(await app.request('/submit-run', { method: 'POST', body: JSON.stringify(faster), headers: { 'content-type': 'application/json' } }));
    assert.equal(eighth.rivalry.bonusGranted, 25);
    await redis.hSet(dayKey, { nemesisId: wraithId });
    faster.rawMetrics.rawTime -= 0.1;
    const nextSamples = Math.round(faster.rawMetrics.rawTime * 10);
    faster.telemetry = Array.from({ length: nextSamples + 1 }, (_, index) => {
      const distance = Math.round((sector.routes['L-L'].pathLength * index) / nextSamples);
      const x = routeXAt(sector.routes['L-L'], distance);
      return [index / 10, x, distance];
    });
    const ninth = await json(await app.request('/submit-run', { method: 'POST', body: JSON.stringify(faster), headers: { 'content-type': 'application/json' } }));
    assert.equal(ninth.rivalry.bonusGranted, 0);
    assert.equal(ninth.rivalry.rivalsDownToday, 8);
  });

  test('Mirror Monday uses the mirrored Sunday route geometry', async () => {
    const sunday = setup(new Date('2026-07-19T12:00:00.000Z'));
    const monday = setup(new Date('2026-07-20T12:00:00.000Z'));
    const sundayDaily = await json(await sunday.app.request('/daily'));
    const mondayDaily = await json(await monday.app.request('/daily'));
    const sundaySector = sundayDaily.sectorDef as SectorDef;
    const mondaySector = mondayDaily.sectorDef as SectorDef;
    assert.equal(mondaySector.mirrorMonday, true);
    assert.equal(mondaySector.routes['L-L'].pathLength, sundaySector.routes['L-L'].pathLength);
    assert.deepEqual(mondaySector.routes['L-L'].centerline, sundaySector.routes['L-L'].centerline.map(([x, distance]) => [-x, distance]));
  });
});
