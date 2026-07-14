/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-floating-promises */
// Client tsconfig is browser-only (`types: []`); Node test modules pulled in
// explicitly, and node:test's `test()` returns a promise the runner drives.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Ghost } from '../../shared/api';
import { decodeTelemetry, ghostReplay } from './ghostReplay';

// Precomputed with the server's compressTelemetry (telemetry.ts) over
// [[0,0,0],[0.1,5,10],[0.2,-3,22],[0.3,0,35],[0.4,2,50]] — kept inline so the
// test needs no cross-boundary import into server code.
const ENCODED = 'AAAAAgoUAg8YAgYaAgQe';
const POINTS: Array<[number, number, number]> = [
  [0, 0, 0],
  [0.1, 5, 10],
  [0.2, -3, 22],
  [0.3, 0, 35],
  [0.4, 2, 50],
];

function ghostOf(telemetry: string | Array<[number, number, number]>): Ghost {
  return { telemetry, finalTime: 0.4, route: 'L-R', landing: 'skip', callsign: 'ACE', date: '2026-07-13' };
}

describe('decodeTelemetry', () => {
  test('round-trips the server-compressed payload back to quantized points', () => {
    assert.deepEqual(decodeTelemetry(ENCODED), POINTS);
  });

  test('empty payload decodes to an empty array', () => {
    assert.deepEqual(decodeTelemetry(''), []);
  });
});

describe('ghostReplay', () => {
  test('reports duration from the last sample', () => {
    assert.equal(ghostReplay(ghostOf(ENCODED)).duration, 0.4);
  });

  test('returns exact sample values at sample times', () => {
    const replay = ghostReplay(ghostOf(ENCODED));
    for (const [t, x, d] of POINTS) {
      const s = replay.positionAt(t);
      assert.equal(s.x, x, `x@${t}`);
      assert.equal(s.d, d, `d@${t}`);
    }
  });

  test('linearly interpolates between samples', () => {
    const replay = ghostReplay(ghostOf(ENCODED));
    // Midway between [0.1,5,10] and [0.2,-3,22] → x=1, d=16 (float tolerance).
    const s = replay.positionAt(0.15);
    assert.ok(Math.abs(s.x - 1) < 1e-9, `x=${s.x}`);
    assert.ok(Math.abs(s.d - 16) < 1e-9, `d=${s.d}`);
    assert.equal(s.finished, false);
    // Quarter-way → alpha 0.25: x = 5 + (-8)*0.25 = 3, d = 10 + 12*0.25 = 13.
    const q = replay.positionAt(0.125);
    assert.ok(Math.abs(q.x - 3) < 1e-9, `x=${q.x}`);
    assert.ok(Math.abs(q.d - 13) < 1e-9, `d=${q.d}`);
  });

  test('clamps before the start and after the end, flagging finished', () => {
    const replay = ghostReplay(ghostOf(ENCODED));
    const before = replay.positionAt(-1);
    assert.deepEqual([before.x, before.d, before.finished], [0, 0, false]);
    const after = replay.positionAt(99);
    assert.deepEqual([after.x, after.d, after.finished], [2, 50, true]);
    assert.equal(replay.positionAt(0.4).finished, true);
  });

  test('accepts an already-decoded telemetry array (union pass-through)', () => {
    const replay = ghostReplay(ghostOf(POINTS));
    assert.equal(replay.duration, 0.4);
    assert.deepEqual(
      [replay.positionAt(0.2).x, replay.positionAt(0.2).d],
      [-3, 22]
    );
  });

  test('an empty ghost never throws and reports finished', () => {
    const replay = ghostReplay(ghostOf([]));
    assert.equal(replay.duration, 0);
    assert.deepEqual(replay.positionAt(0), { x: 0, d: 0, finished: true });
  });
});
