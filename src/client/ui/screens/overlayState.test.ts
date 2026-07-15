/// <reference types="node" />
/* eslint-disable @typescript-eslint/no-floating-promises */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { boardEmptyMessage, OverlayState } from './overlayState';

describe('full board overlay state', () => {
  test('opens on FIRST RUN by default', () => {
    const state = new OverlayState();
    state.open();
    assert.equal(state.isOpen, true);
    assert.equal(state.tab, 'first');
  });

  test('can open directly on BEST TIME', () => {
    const state = new OverlayState();
    state.open('best');
    assert.equal(state.isOpen, true);
    assert.equal(state.tab, 'best');
  });

  test('tabs switch while open', () => {
    const state = new OverlayState();
    state.open();
    state.selectTab('best');
    assert.equal(state.tab, 'best');
  });

  test('empty boards render the directed empty state', () => {
    assert.equal(boardEmptyMessage(0), 'NO RUNS LOGGED — FLY THE SECTOR TO CLAIM RANK 1');
    assert.equal(boardEmptyMessage(1), null);
  });

  test('the shared close action closes the overlay', () => {
    const state = new OverlayState();
    state.open();
    state.close();
    assert.equal(state.isOpen, false);
  });
});
