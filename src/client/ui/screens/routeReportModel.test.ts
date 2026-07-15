/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-floating-promises */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { LeaderboardResponse } from '../../../shared/api';
import { buildRouteReport, REPORT_ROUTES } from './routeReportModel';

const empty: LeaderboardResponse = { rows: [], ownRow: null };

describe('route report model', () => {
  test('always exposes all four route combinations and a directed empty state', () => {
    const model = buildRouteReport({ first: empty, best: empty });
    assert.equal(model.empty, true);
    assert.deepEqual(model.lines.map((line) => line.route), REPORT_ROUTES);
  });

  test('derives field percentages and fastest times from existing human board rows', () => {
    const rows = [
      { rank: 1, userId: 'a', route: 'L-L', time: 14.36 },
      { rank: 2, userId: 'b', route: 'R-R', time: 14.68 },
      { rank: 3, userId: 'c', route: 'R-R', time: 15.2 },
      { rank: 4, userId: 'bot', route: 'L-R', time: 10, isSquadron: true },
    ];
    const best: LeaderboardResponse = { rows, ownRow: rows[0] ?? null };
    const model = buildRouteReport({ first: empty, best });
    assert.deepEqual(model.lines.map((line) => line.fieldPercent), [33, 0, 0, 67]);
    assert.deepEqual(model.lines.map((line) => line.fastest), [14.36, null, null, 14.68]);
    assert.match(model.headline, /FIELD FAVORS R-R · 67%/);
  });

  test('combines first, best, and the just-finished run for the YOU column', () => {
    const firstOwn = { rank: 8, userId: 'pilot', route: 'L-R', time: 16.02 };
    const bestOwn = { rank: 4, userId: 'pilot', route: 'R-L', time: 15.44 };
    const first: LeaderboardResponse = { rows: [firstOwn], ownRow: firstOwn };
    const best: LeaderboardResponse = { rows: [bestOwn], ownRow: bestOwn };
    const model = buildRouteReport({ first, best }, { route: 'R-L', time: 15.32 });
    assert.equal(model.lines.find((line) => line.route === 'L-R')?.ownBest, 16.02);
    assert.equal(model.lines.find((line) => line.route === 'R-L')?.ownBest, 15.32);
    assert.equal(model.lines.find((line) => line.route === 'R-L')?.isOwnLine, true);
  });
});
