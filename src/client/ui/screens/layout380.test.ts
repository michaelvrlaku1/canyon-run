/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-floating-promises */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { SECTOR_NAMES } from '../../../shared/names';
import { entryFailurePanel } from '../entryFailure';
import { estimatedTextWidth, fitSingleLineFontSize, SAFE_WIDTH, SCREEN_GUTTER, VIEW } from './theme';
import { sectorHeader } from './viewModels';

describe('380px screen bounds', () => {
  test('the shared safe area stays inside the fixed viewport', () => {
    assert.equal(VIEW.W, 380);
    assert.equal(SAFE_WIDTH, 352);
    assert.equal(SCREEN_GUTTER + SAFE_WIDTH + SCREEN_GUTTER, VIEW.W);
  });

  test('every seeded sector header fits on one line', () => {
    for (const name of SECTOR_NAMES) {
      const header = sectorHeader('9W', name);
      const size = fitSingleLineFontSize(header, 20, SAFE_WIDTH, 15);
      assert.ok(estimatedTextWidth(header, size) <= SAFE_WIDTH, `${header} estimated at ${estimatedTextWidth(header, size)}px`);
    }
  });

  test('all tactical error labels fit the same safe area', () => {
    const panels = [
      entryFailurePanel({ ok: false, error: { kind: 'http', status: 401, message: 'expired' }, retryable: false }),
      entryFailurePanel({ ok: false, error: { kind: 'network', message: 'offline' }, retryable: true }),
      entryFailurePanel({ ok: false, error: { kind: 'parse', status: 200, message: 'bad daily' }, retryable: false }),
    ];

    for (const panel of panels) {
      const size = fitSingleLineFontSize(panel.label, 24, SAFE_WIDTH, 16);
      assert.ok(estimatedTextWidth(panel.label, size) <= SAFE_WIDTH);
    }
  });
});
