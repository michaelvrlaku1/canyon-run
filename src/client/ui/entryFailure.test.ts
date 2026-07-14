/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-floating-promises */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { entryFailurePanel } from './entryFailure';

describe('entryFailurePanel', () => {
  test('401 renders SESSION EXPIRED with REFRESH and never RESYNC', () => {
    const panel = entryFailurePanel({
      ok: false,
      error: { kind: 'http', status: 401, message: 'Authentication required' },
      retryable: false,
    });
    assert.deepEqual(panel, {
      label: 'SESSION EXPIRED',
      detail: 'REFRESH TO RECONNECT',
      actionLabel: 'REFRESH',
      action: 'refresh',
    });
    assert.notEqual(panel.actionLabel, 'RESYNC');
  });

  test('network failure renders UPLINK LOST with RETRY', () => {
    assert.deepEqual(
      entryFailurePanel({
        ok: false,
        error: { kind: 'network', message: 'Failed to fetch' },
        retryable: true,
      }),
      {
        label: 'UPLINK LOST',
        detail: 'DAILY SECTOR UNAVAILABLE',
        actionLabel: 'RETRY',
        action: 'retry',
      },
    );
  });

  test('malformed daily data renders UPLINK LOST with REFRESH', () => {
    assert.deepEqual(
      entryFailurePanel({
        ok: false,
        error: { kind: 'parse', status: 200, message: 'Malformed daily response' },
        retryable: false,
      }),
      {
        label: 'UPLINK LOST',
        detail: 'INVALID DAILY SECTOR DATA',
        actionLabel: 'REFRESH',
        action: 'refresh',
      },
    );
  });
});
