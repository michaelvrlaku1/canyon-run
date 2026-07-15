import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { hitTargetBounds, MIN_HIT_TARGET } from './hitTarget';

void describe('panel hit targets', () => {
  void test('preserves visible bounds that already meet the minimum', () => {
    assert.deepEqual(hitTargetBounds(14, 20, 171, 48), {
      x: 14,
      y: 20,
      width: 171,
      height: 48,
    });
  });

  void test('expands a short panel around its center to exactly 44px', () => {
    assert.deepEqual(hitTargetBounds(14, 20, 171, 28), {
      x: 14,
      y: 12,
      width: 171,
      height: MIN_HIT_TARGET,
    });
  });
});
