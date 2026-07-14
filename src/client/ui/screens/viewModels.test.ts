/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-floating-promises */
// Client tsconfig is browser-only (`types: []`); Node test modules are pulled in
// explicitly, and node:test's `test()` returns a promise the runner drives.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Nemesis } from '../../../shared/api';
import {
  formatCountdown,
  firstRunChipState,
  landingCell,
  landingIcon,
  markCallsign,
  msUntilNextUtcSector,
  sectorClockState,
  nemesisChip,
  nemesisLine,
  runLabel,
  sectorHeader,
  truncateWithEllipsis,
} from './viewModels';

describe('countdown', () => {
  test('formatCountdown pads to HH:MM:SS', () => {
    assert.equal(formatCountdown(27_733_000), '07:42:13');
    assert.equal(formatCountdown(0), '00:00:00');
    assert.equal(formatCountdown(-5000), '00:00:00');
    assert.equal(formatCountdown(3_661_000), '01:01:01');
  });

  test('msUntilNextUtcSector measures to the next 00:00 UTC', () => {
    assert.equal(msUntilNextUtcSector('2026-07-13T16:17:47.000Z'), 27_733_000);
    assert.equal(msUntilNextUtcSector('2026-07-13T00:00:00.000Z'), 86_400_000);
    assert.equal(formatCountdown(msUntilNextUtcSector('2026-07-13T16:17:47.000Z')), '07:42:13');
  });

  test('UTC rollover flips the countdown and requires a fresh sector/boards fetch', () => {
    assert.deepEqual(sectorClockState('2026-07-13', '2026-07-13T23:59:59.000Z'), {
      remainingMs: 1_000,
      rolledOver: false,
      shouldRefetch: false,
    });
    assert.deepEqual(sectorClockState('2026-07-13', '2026-07-14T00:00:01.000Z'), {
      remainingMs: 86_399_000,
      rolledOver: true,
      shouldRefetch: true,
    });
  });
});

describe('nemesis', () => {
  const squadron: Nemesis = { id: 'sqdn:HALCYON', callsign: '◇ HALCYON-R', isSquadron: true, time: 31.32, gap: 0.22 };
  const human: Nemesis = { id: 't2_dust', callsign: 'DUSTRUNNER', isSquadron: false, time: 30.44, gap: 0.66 };

  test('nemesisLine matches the SPEC §3.1 example verbatim', () => {
    assert.equal(nemesisLine(squadron), '▲ 0.22s BEHIND: HALCYON-R ◇');
  });

  test('nemesisLine for a human carries no ◇', () => {
    assert.equal(nemesisLine(human), '▲ 0.66s BEHIND: DUSTRUNNER');
  });

  test('nemesisLine is null when the player leads', () => {
    assert.equal(nemesisLine(null), null);
  });

  test('nemesisChip carries the live gap', () => {
    assert.equal(nemesisChip(squadron), 'NEMESIS HALCYON-R ◇ · ▲0.22s');
    assert.equal(nemesisChip(null), null);
  });

  test('markCallsign strips the ◇ prefix and re-marks squadron rows', () => {
    assert.equal(markCallsign('◇ WRAITH', true), 'WRAITH ◇');
    assert.equal(markCallsign('ALFA', false), 'ALFA');
    assert.equal(markCallsign('ALFA', undefined), 'ALFA');
  });
});

describe('misc view models', () => {
  test('runLabel picks FIRST RUN vs BEST', () => {
    assert.equal(runLabel({ isFirstRun: true }), 'FIRST RUN');
    assert.equal(runLabel({ isFirstRun: false }), 'BEST');
  });

  test('landingIcon maps Landing tokens', () => {
    assert.equal(landingIcon('stick'), '◆');
    assert.equal(landingIcon('crash'), '✕');
    assert.equal(landingIcon('skip'), '–');
    assert.equal(landingIcon(undefined), '');
    assert.equal(landingIcon('bogus'), '');
  });

  test('landingCell maps semantic glyph colors', () => {
    assert.deepEqual(landingCell('stick'), { glyph: '◆', color: '#4ADE80' });
    assert.deepEqual(landingCell('crash'), { glyph: '✕', color: '#FF4757' });
    assert.deepEqual(landingCell('skip'), { glyph: '–', color: '#4A5B7A' });
    assert.deepEqual(landingCell(undefined), { glyph: '', color: '#4A5B7A' });
  });

  test('truncateWithEllipsis preserves short labels and clips long callsigns', () => {
    assert.equal(truncateWithEllipsis('ALFA', 8), 'ALFA');
    assert.equal(truncateWithEllipsis('EXTREMELY-LONG-PILOT', 10), 'EXTREMELY…');
    assert.equal(truncateWithEllipsis('ALFA', 1), '…');
    assert.equal(truncateWithEllipsis('ALFA', 0), '');
  });

  test('firstRunChipState maps not-flown and locked Redis day states', () => {
    assert.deepEqual(firstRunChipState({}), { status: 'notflown' });
    assert.deepEqual(firstRunChipState({ firstTime: '31.1', firstLanding: 'stick' }), {
      status: 'locked',
      timeText: '31.10s',
      landing: 'stick',
    });
    assert.deepEqual(firstRunChipState({ firstTime: 'not-a-time' }), { status: 'notflown' });
  });

  test('sectorHeader composes the plate text', () => {
    assert.equal(sectorHeader('7G', 'THE WIDOWMAKER'), 'SECTOR 7G: THE WIDOWMAKER');
  });
});
