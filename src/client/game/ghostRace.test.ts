/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-floating-promises */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { DailyResponse, GhostResponse } from '../../shared/api';
import type { ApiResult } from '../net/api';
import { loadSquadronGhosts } from './ghostRace';

const squadron: DailyResponse['squadron'] = [
  { callsign: '◇ ROOKIE-9', time_ms: 30_000, route: 'L-L', landing: 'skip', ghostRef: 'rookie' },
  { callsign: '◇ WRAITH', time_ms: 24_000, route: 'R-L', landing: 'stick', ghostRef: 'wraith' },
];

const ghost = (callsign: string): GhostResponse => ({
  callsign,
  telemetry: [[0, 0, 0], [1, 4, 100]],
  finalTime: 1,
  route: 'L-L',
  landing: 'skip',
  date: '2026-07-13',
});

describe('loadSquadronGhosts', () => {
  test('loads every available squadron replay', async () => {
    const load = async (ref: string): Promise<ApiResult<GhostResponse>> => ({
      ok: true,
      data: ghost(ref),
    });
    const result = await loadSquadronGhosts({ date: '2026-07-13', squadron }, load);

    assert.deepEqual(result.map(({ ghostRef }) => ghostRef), ['rookie', 'wraith']);
    assert.deepEqual(result[1]?.replay.positionAt(0.5), { x: 2, d: 50, finished: false });
  });

  test('skips a failed ghost without rejecting the group', async () => {
    const load = async (ref: string): Promise<ApiResult<GhostResponse>> =>
      ref === 'rookie'
        ? { ok: false, error: { kind: 'http', status: 404, message: 'missing' }, retryable: false }
        : { ok: true, data: ghost(ref) };
    const result = await loadSquadronGhosts({ date: '2026-07-13', squadron }, load);

    assert.deepEqual(result.map(({ ghostRef }) => ghostRef), ['wraith']);
  });
});
