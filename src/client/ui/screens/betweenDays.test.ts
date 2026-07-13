/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-floating-promises */
// Client tsconfig is browser-only (`types: []`); Node test modules are pulled in
// explicitly, and node:test's `test()` returns a promise the runner drives.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { elementDisplay, tomorrowTease, voteWidgetModel } from './betweenDays';

const VOTE = { optionA: 'DRIFT_ICE', optionB: 'BLACKOUT', countA: '128', countB: '92' };

describe('elementDisplay', () => {
  test('maps known element ids to icon + spaced label', () => {
    assert.deepEqual(elementDisplay('DRIFT_ICE'), { icon: '❄', label: 'DRIFT ICE' });
    assert.deepEqual(elementDisplay('BLACKOUT'), { icon: '⚫', label: 'BLACKOUT' });
    assert.deepEqual(elementDisplay('GRAVITY_WELL'), { icon: '🌀', label: 'GRAVITY WELL' });
  });

  test('falls back for unknown ids', () => {
    assert.deepEqual(elementDisplay('MYSTERY_X'), { icon: '◆', label: 'MYSTERY X' });
  });
});

describe('tomorrowTease (SAUCE §6)', () => {
  test('redacts the name and shows confirmed element + vote icons', () => {
    assert.equal(
      tomorrowTease({ sectorCode: '4K', confirmedElement: 'DRIFT_ICE', voteState: VOTE }),
      'TOMORROW — SECTOR 4K: ██████████ · CONFIRMED: DRIFT ICE · VOTE DECIDING: ❄ vs ⚫'
    );
  });
});

describe('voteWidgetModel (SPEC §6.4)', () => {
  test('unlocked when the player has not voted; percentages from the tally', () => {
    const widget = voteWidgetModel(VOTE);
    assert.equal(widget.locked, false);
    assert.equal(widget.totalVotes, 220);
    assert.deepEqual(
      widget.options.map((o) => [o.id, o.percent, o.selected]),
      [
        ['DRIFT_ICE', 58, false],
        ['BLACKOUT', 42, false],
      ]
    );
  });

  test('locks and marks the selection once the player has voted', () => {
    const widget = voteWidgetModel(VOTE, 'BLACKOUT');
    assert.equal(widget.locked, true);
    assert.equal(widget.options[0]?.selected, false);
    assert.equal(widget.options[1]?.selected, true);
  });

  test('handles a zero tally without dividing by zero', () => {
    const widget = voteWidgetModel({ optionA: 'DRIFT_ICE', optionB: 'BLACKOUT', countA: '0', countB: '0' });
    assert.equal(widget.totalVotes, 0);
    assert.equal(widget.options[0]?.percent, 0);
    assert.equal(widget.options[1]?.percent, 0);
  });

  test('treats empty brand-new-day options as tallying', () => {
    const widget = voteWidgetModel({});
    assert.equal(widget.tallying, true);
    assert.deepEqual(widget.options, []);
    assert.equal(
      tomorrowTease({ sectorCode: '', confirmedElement: '', voteState: {} }),
      'TOMORROW — TALLYING…',
    );
  });
});
