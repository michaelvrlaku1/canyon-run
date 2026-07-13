import type { SectorDef } from '../../shared/api';
import {
  authoredTrackForSector,
  LOCAL_TEST_TRACK,
  type ClientSectorDef,
} from '../../shared/authoredTrack';
import { routeDefinitionsForTrack } from '../../shared/trackRoutes';

export { LOCAL_TEST_TRACK } from '../../shared/authoredTrack';

export const LOCAL_TEST_SECTOR: ClientSectorDef = {
  date: '2026-07-13',
  seed: 4933,
  code: 'LOCAL-TEST',
  name: 'DAY 1 CANYON',
  elements: ['DEBRIS_DRIFT', 'DRIFT_ICE'],
  voteOptions: ['CROSSWIND', 'GRAVITY_WELL'],
  routes: routeDefinitionsForTrack(LOCAL_TEST_TRACK),
  medalTimes: { gold: 21.84, silver: 25.44, bronze: 30.24 },
  oneHullSunday: false,
  mirrorMonday: false,
  track: LOCAL_TEST_TRACK,
};

export function authoredDailySector(sector: SectorDef): ClientSectorDef {
  return {
    ...sector,
    track: authoredTrackForSector(sector),
  };
}
