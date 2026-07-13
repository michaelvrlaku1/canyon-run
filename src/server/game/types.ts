// src/server/game/types.ts — server-internal game types.
// The API-surface model types now live in the shared contract; they are
// re-exported here so existing server imports (`from './types'`) keep working.
import type { Ghost } from '../../shared/api';

export type {
  Ghost,
  Landing,
  Route,
  RouteDefinition,
  RunSubmission,
  SectorDef,
  TelemetryPoint,
} from '../../shared/api';

// Server-internal types (not part of the client contract) stay here.

export type SquadronEntry = Ghost & {
  id: string;
  ghostRef: string;
  isSquadron: true;
  time_ms: number;
};

export type AuthUser = { id: string; username: string };
