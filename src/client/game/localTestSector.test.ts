import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSector } from '../../server/game/seed';
import { authoredDailySector } from './localTestSector';

void test('authored daily track is deterministic and matches server route geometry', () => {
  const serverSector = buildSector('2026-07-13');
  const first = authoredDailySector(serverSector);
  const second = authoredDailySector(buildSector('2026-07-13'));

  assert.deepEqual(first.track, second.track);
  assert.deepEqual(first.routes, second.routes);
  assert.equal(first.track.forks.length, 2);
  assert.ok(first.track.boostGates.length > 0);
  assert.ok(first.track.elements.some((element) => element.type === 'HULL_REPAIR'));
});
