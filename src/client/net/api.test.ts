/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-floating-promises */
// The client tsconfig sets `types: []` (browser-only), so the Node test-runner
// modules below are pulled in explicitly for this test file. The disable above
// mirrors src/server/test/api.integration.test.ts: node:test's `test()` returns
// a promise that the runner drives, so the calls are intentionally not awaited.
import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import * as api from './api';
import type { RunSubmission } from '../../shared/api';

type Recorded = { url: string; method: string; body: string | undefined };

const originalFetch = globalThis.fetch;
let calls: Recorded[] = [];

/** Replace global fetch with a recorder that answers via `responder`. */
function mockFetch(responder: (req: Recorded) => Response | Promise<Response>): void {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const record: Recorded = {
      url: typeof input === 'string' ? input : input.toString(),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? init.body : undefined,
    };
    calls.push(record);
    return responder(record);
  }) as typeof fetch;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const SUBMISSION: RunSubmission = {
  route: 'L-L',
  landing: 'skip',
  telemetry: [
    [0, 0, 0],
    [0.1, 0, 10],
  ],
  rawMetrics: { rawTime: 5, gatesHit: 2, gatesOnChosenRoute: 2, hullRemaining: 3, hullMax: 3 },
};

afterEach(() => {
  globalThis.fetch = originalFetch;
  calls = [];
});

describe('typed API client — routing & serialization', () => {
  test('getDaily GETs /api/daily and unwraps the payload', async () => {
    const payload = {
      date: '2026-07-13',
      serverTime: '2026-07-13T12:00:00.000Z',
      sectorDef: {
        date: '2026-07-13',
        seed: 1,
        code: '7G',
        name: 'THE WIDOWMAKER',
        elements: [],
        voteOptions: ['DRIFT_ICE', 'BLACKOUT'],
        routes: {},
        medalTimes: { gold: 20, silver: 24, bronze: 28 },
        oneHullSunday: false,
        mirrorMonday: false,
      },
      userDayState: {},
      profile: {},
      voteState: {},
      podiumGhostRefs: [],
      squadron: [],
      yesterdayPodium: [],
    };
    mockFetch(() => jsonResponse(payload));
    const result = await api.getDaily();
    assert.equal(calls[0]?.url, '/api/daily');
    assert.equal(calls[0]?.method, 'GET');
    assert.equal(calls[0]?.body, undefined);
    assert.deepEqual(result, { ok: true, data: payload });
  });

  test('submitRun POSTs the run as a JSON body', async () => {
    mockFetch(() => jsonResponse({ finalTime: 1, runScore: 2, dailyCAI: 3 }));
    const result = await api.submitRun(SUBMISSION);
    assert.equal(calls[0]?.url, '/api/submit-run');
    assert.equal(calls[0]?.method, 'POST');
    assert.deepEqual(JSON.parse(calls[0]?.body ?? 'null'), SUBMISSION);
    assert.ok(result.ok);
  });

  test('getGhost percent-encodes the code into the path', async () => {
    mockFetch(() => jsonResponse({ callsign: 'ALFA' }));
    await api.getGhost('SC-RUN:260713-ABC123');
    assert.equal(calls[0]?.url, '/api/ghost/SC-RUN%3A260713-ABC123');
    assert.equal(calls[0]?.method, 'GET');
  });

  test('exportGhost POSTs with no body', async () => {
    mockFetch(() => jsonResponse({ code: 'SC-RUN:260713-ABCDEF' }));
    const result = await api.exportGhost();
    assert.equal(calls[0]?.url, '/api/ghost/export');
    assert.equal(calls[0]?.method, 'POST');
    assert.equal(calls[0]?.body, undefined);
    assert.ok(result.ok);
  });

  test('claimGhost serializes its request body', async () => {
    mockFetch(() => jsonResponse({ bonusGranted: true }));
    await api.claimGhost({ code: 'SC-RUN:260713-ABC123' });
    assert.equal(calls[0]?.url, '/api/ghost/claim');
    assert.equal(calls[0]?.method, 'POST');
    assert.deepEqual(JSON.parse(calls[0]?.body ?? 'null'), { code: 'SC-RUN:260713-ABC123' });
  });

  test('vote serializes its request body', async () => {
    mockFetch(() => jsonResponse({ tally: { countA: '1', countB: '0' } }));
    await api.vote({ option: 'ROCKSLIDE' });
    assert.equal(calls[0]?.url, '/api/vote');
    assert.deepEqual(JSON.parse(calls[0]?.body ?? 'null'), { option: 'ROCKSLIDE' });
  });

  test('register serializes its request body', async () => {
    mockFetch(() => jsonResponse({ registryNumber: 1 }));
    await api.register({ callsign: 'ALFA_1' });
    assert.equal(calls[0]?.url, '/api/registry');
    assert.deepEqual(JSON.parse(calls[0]?.body ?? 'null'), { callsign: 'ALFA_1' });
  });

  test('getLeaderboard builds a query string from board + route', async () => {
    mockFetch(() => jsonResponse({ rows: [], ownRow: null }));
    await api.getLeaderboard({ board: 'best', route: 'L-R' });
    assert.equal(calls[0]?.url, '/api/leaderboard?board=best&route=L-R');
  });

  test('getLeaderboard omits the query string when no params are given', async () => {
    mockFetch(() => jsonResponse({ rows: [], ownRow: null }));
    await api.getLeaderboard();
    assert.equal(calls[0]?.url, '/api/leaderboard');
  });
});

describe('typed API client — failure classification', () => {
  test('a 4xx returns a non-retryable http failure carrying the server message', async () => {
    mockFetch(() => jsonResponse({ status: 'error', message: 'Vote already cast' }, 400));
    const result = await api.vote({ option: 'x' });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.retryable, false);
      assert.equal(result.error.kind, 'http');
      assert.equal(result.error.status, 400);
      assert.equal(result.error.message, 'Vote already cast');
    }
  });

  test('a 401 is non-retryable', async () => {
    mockFetch(() => jsonResponse({ status: 'error', message: 'Authentication required' }, 401));
    const result = await api.getDaily();
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.retryable, false);
  });

  test('a 5xx returns a retryable http failure', async () => {
    mockFetch(() => jsonResponse({ status: 'error', message: 'Internal server error' }, 500));
    const result = await api.getDaily();
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.retryable, true);
      assert.equal(result.error.status, 500);
    }
  });

  test('a network error is a retryable network failure', async () => {
    globalThis.fetch = (async () => {
      throw new TypeError('Failed to fetch');
    }) as typeof fetch;
    const result = await api.getDaily();
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.error.kind, 'network');
      assert.equal(result.retryable, true);
    }
  });

  test('an aborted request is classified as a retryable timeout', async () => {
    globalThis.fetch = (async () => {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }) as typeof fetch;
    const result = await api.getDaily();
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.error.kind, 'timeout');
      assert.equal(result.retryable, true);
    }
  });

  test('a non-JSON body is a non-retryable parse failure', async () => {
    mockFetch(
      () => new Response('<html>502 Bad Gateway</html>', { status: 200, headers: { 'content-type': 'text/html' } })
    );
    const result = await api.getDaily();
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.error.kind, 'parse');
      assert.equal(result.retryable, false);
    }
  });

  test('a malformed successful /daily payload is a non-retryable parse failure', async () => {
    mockFetch(() => jsonResponse({ date: '2026-07-13', squadron: [] }));
    const result = await api.getDaily();
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.error.kind, 'parse');
      assert.equal(result.error.message, 'Malformed daily response');
      assert.equal(result.retryable, false);
    }
  });
});
