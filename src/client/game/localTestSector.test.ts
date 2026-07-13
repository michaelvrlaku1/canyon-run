import assert from 'node:assert/strict';
import { test } from 'node:test';
import { authoredTrackForSector } from '../../shared/authoredTrack';
import { routeDefinitionsForTrack } from '../../shared/trackRoutes';
import { authoredDailySector, LOCAL_TEST_SECTOR } from './localTestSector';

void test('authored daily track is deterministic and matches server route geometry', () => {
  const first = authoredDailySector(LOCAL_TEST_SECTOR);
  const second = authoredTrackForSector(LOCAL_TEST_SECTOR);

  assert.deepEqual(first.track, second);
  assert.deepEqual(first.routes, routeDefinitionsForTrack(first.track));
  assert.equal(first.track.forks.length, 2);
  assert.ok(first.track.boostGates.length > 0);
  assert.ok(first.track.elements.some((element) => element.type === 'HULL_REPAIR'));
});
