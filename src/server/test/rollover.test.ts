/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-floating-promises */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createApi } from '../routes/api';
import { MemoryRedis } from './memory-redis';
import type { Route } from '../game/types';

// Determinism + rollover across 2026-07-16 … 2026-07-30 (15 days). Every run
// uses an isolated in-memory Redis and future dates only — it never touches the
// real today (2026-07-13) or any live key.
const ROUTES: Route[] = ['L-L', 'L-R', 'R-L', 'R-R'];
const USER = { id: 't2_rollover', username: 'ROLLOVER' };

function datesFrom(startISO: string, days: number): string[] {
  const start = Date.parse(`${startISO}T00:00:00Z`);
  return Array.from({ length: days }, (_, index) =>
    new Date(start + index * 86_400_000).toISOString().slice(0, 10)
  );
}
const DATES = datesFrom('2026-07-16', 15);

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

const previousDate = (date: string): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

describe('15-day rollover — per-date determinism, squadron, boards', () => {
  for (const date of DATES) {
    test(`${date}: deterministic sector, 5 phantoms with valid ghosts, boards init`, async () => {
      const { app } = setup(date);

      // Determinism: two independent calls yield an identical SectorDef.
      const first = await json(await app.request('/daily'));
      const second = await json(await app.request('/daily'));
      assert.equal(first.date, date);
      assert.equal(first.sectorDef.date, date);
      assert.deepEqual(first.sectorDef, second.sectorDef);

      // Five Phantom Squadron ghosts, each valid and at or under 2.5KB.
      assert.equal(first.squadron.length, 5);
      for (const phantom of first.squadron) {
        const ghost = await json(await app.request(`/ghost/${encodeURIComponent(phantom.ghostRef)}`));
        assert.equal(typeof ghost.telemetry, 'string');
        const bytes = Buffer.byteLength(ghost.telemetry);
        assert.ok(bytes <= 2500, `${phantom.callsign} ghost was ${bytes} bytes`);
        assert.ok(ROUTES.includes(ghost.route), `${phantom.callsign} route ${ghost.route}`);
      }

      // Boards initialize empty: FIRST RUN is humans-only (no ◇ rows), BEST TIME
      // interleaves the five squadron rows, sorted ascending by time.
      const firstBoard = await json(await app.request('/leaderboard?board=first'));
      assert.equal(firstBoard.rows.length, 0);
      assert.equal(firstBoard.ownRow, null);

      const bestBoard = await json(await app.request('/leaderboard?board=best'));
      assert.equal(bestBoard.rows.length, 5);
      assert.ok(bestBoard.rows.every((row: any) => row.isSquadron === true));
      const times = bestBoard.rows.map((row: any) => row.time);
      assert.deepEqual(times, [...times].sort((a: number, b: number) => a - b));
      assert.equal(bestBoard.ownRow, null);
    });
  }
});

describe('15-day rollover — sequencing & mirroring', () => {
  test('no-vote days roll over cleanly across the full span (shared store)', async () => {
    const redis = new MemoryRedis();
    let mirrorMondays = 0;

    for (const date of DATES) {
      const { app } = setup(date, redis);
      const daily = await json(await app.request('/daily'));
      assert.equal(daily.sectorDef.date, date);

      for (const route of ROUTES) {
        const def = daily.sectorDef.routes[route];
        assert.ok(def.pathLength > 0 && def.parTime > 0 && def.gates >= 1, `${date} ${route} geometry`);
      }
      assert.equal(daily.squadron.length, 5);

      // Determinism holds even as the shared store accumulates prior days.
      const again = await json(await app.request('/daily'));
      assert.deepEqual(daily.sectorDef, again.sectorDef);

      // Nobody voted: once the vote hash is materialized (it is initialized
      // inside sector(), which races the first call's concurrent voteState
      // read), the tally is a clean zero and the day still builds.
      assert.equal(again.voteState.countA, '0');
      assert.equal(again.voteState.countB, '0');

      if (daily.sectorDef.mirrorMonday) mirrorMondays += 1;
    }

    assert.ok(mirrorMondays >= 1, 'expected at least one Mirror Monday in range');
  });

  test('each Mirror Monday mirrors the prior Sunday geometry', async () => {
    let found = 0;

    for (const date of DATES) {
      const monday = await json(await setup(date).app.request('/daily'));
      if (!monday.sectorDef.mirrorMonday) continue;
      found += 1;

      const sunday = await json(await setup(previousDate(date)).app.request('/daily'));
      for (const route of ROUTES) {
        const m = monday.sectorDef.routes[route];
        const s = sunday.sectorDef.routes[route];
        // Copied straight from Sunday.
        assert.equal(m.pathLength, s.pathLength);
        assert.equal(m.parTime, s.parTime);
        assert.equal(m.gates, s.gates);
        assert.equal(m.halfWidth, s.halfWidth);
        assert.equal(m.danger, s.danger);
        // Mirrored across the x axis.
        assert.deepEqual(m.centerline, s.centerline.map((pt: [number, number]) => [-pt[0], pt[1]]));
        assert.deepEqual(m.gatePositions, s.gatePositions.map((pt: [number, number]) => [-pt[0], pt[1]]));
      }
    }

    assert.ok(found >= 1, 'expected at least one Mirror Monday in 2026-07-16..30');
  });
});
