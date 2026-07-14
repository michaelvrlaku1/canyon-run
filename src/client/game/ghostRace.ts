import type { DailyResponse } from '../../shared/api';
import { getGhost } from '../net/api';
import { ghostReplay, type GhostReplay } from './ghostReplay';

export const SQUADRON_GHOST_LOAD_KEY = 'canyon-run:squadron-ghosts';
export const MAX_VISIBLE_SQUADRON_GHOSTS = 3;

export type LoadedSquadronGhost = {
  callsign: string;
  ghostRef: string;
  replay: GhostReplay;
};

export type SquadronGhostLoad = {
  date: string;
  promise: Promise<LoadedSquadronGhost[]>;
};

type GhostLoader = typeof getGhost;

/** Loads every deterministic squadron replay; individual failures are skipped. */
export async function loadSquadronGhosts(
  daily: Pick<DailyResponse, 'date' | 'squadron'>,
  loadGhost: GhostLoader = getGhost,
): Promise<LoadedSquadronGhost[]> {
  const loaded = await Promise.all(
    daily.squadron.map(async ({ callsign, ghostRef }) => {
      try {
        const result = await loadGhost(ghostRef);
        if (!result.ok) return null;
        return { callsign, ghostRef, replay: ghostReplay(result.data) };
      } catch {
        return null;
      }
    }),
  );
  return loaded.filter((ghost): ghost is LoadedSquadronGhost => ghost !== null);
}
