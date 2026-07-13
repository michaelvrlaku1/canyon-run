/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-floating-promises */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createApi } from '../routes/api';
import { keys } from '../game/redis';
import { MemoryRedis } from './memory-redis';

// Isolated in-memory Redis, future dates only — never touches real today.
const USER = { id: 't2_me', username: 'ME' };

function setup(dateISO: string, redis = new MemoryRedis()) {
  const now = new Date(`${dateISO}T12:00:00.000Z`);
  const app = createApi({ redis, auth: () => USER, now: () => now });
  return { app, redis };
}

async function json(response: Response): Promise<Record<string, any>> {
  const body = await response.json();
  assert.ok(body && typeof body === 'object');
  return body as Record<string, any>;
}

/** Seed a completed finisher on a given date's BEST TIME board. `createdAt` must
 *  be set or profile() would re-init and overwrite the callsign. */
async function seedFinisher(
  redis: MemoryRedis,
  date: string,
  id: string,
  callsign: string,
  timeMs: number,
  route: string,
  landing: string
): Promise<void> {
  await redis.zAdd(keys.leaderboard(date, 'best'), { member: id, score: timeMs });
  await redis.hSet(keys.userDay(id, date), { bestRoute: route, bestLanding: landing, bestTime: String(timeMs / 1000) });
  await redis.hSet(keys.profile(id), { callsign, createdAt: `${date}T00:00:00Z`, cumulativeCAI: '0', rank: 'Recruit' });
}

describe('yesterdayPodium on /daily', () => {
  test('returns yesterday BEST TIME top-3, ordered, with resolved callsigns', async () => {
    const redis = new MemoryRedis();
    const YDAY = '2026-07-19';
    await seedFinisher(redis, YDAY, 't2_a', 'ACE', 30_000, 'L-R', 'stick');
    await seedFinisher(redis, YDAY, 't2_b', 'BRAVO', 31_000, 'R-L', 'skip');
    await seedFinisher(redis, YDAY, 't2_c', 'CILLA', 32_000, 'L-L', 'crash');
    await seedFinisher(redis, YDAY, 't2_d', 'DELTA', 33_000, 'R-R', 'stick'); // 4th → excluded

    const { app } = setup('2026-07-20', redis);
    const podium = (await json(await app.request('/daily'))).yesterdayPodium as any[];

    assert.equal(podium.length, 3);
    assert.deepEqual(podium.map((r) => r.rank), [1, 2, 3]);
    assert.deepEqual(podium.map((r) => r.callsign), ['ACE', 'BRAVO', 'CILLA']);
    assert.deepEqual(podium.map((r) => r.time), [30, 31, 32]);
    assert.deepEqual(podium.map((r) => r.route), ['L-R', 'R-L', 'L-L']);
    assert.deepEqual(podium.map((r) => r.landing), ['stick', 'skip', 'crash']);
    assert.equal(podium.every((r) => typeof r.userId === 'string' && typeof r.ghostRef === 'string'), true);
    assert.equal(podium.every((r) => r.isSquadron === false), true);
    assert.equal(podium.some((r) => r.callsign === 'DELTA'), false);
  });

  test('day-one (no yesterday board) returns an empty podium and never throws', async () => {
    const { app } = setup('2026-07-16'); // fresh store; nothing seeded for 2026-07-15
    const daily = await json(await app.request('/daily'));
    assert.deepEqual(daily.yesterdayPodium, []);
  });
});
