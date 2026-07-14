// src/client/net/api.ts — Typed transport layer for all 8 Canyon Run
// endpoints (SPEC v2 §8). Pure transport: JSON in/out, ~8s timeout, typed
// discriminated results. No caching, no state, no UI. Every request/response
// shape is imported from the shared contract — none are redeclared here.
import type {
  DailyResponse,
  GhostClaimRequest,
  GhostClaimResponse,
  GhostExportResponse,
  GhostResponse,
  LeaderboardQuery,
  LeaderboardResponse,
  RegistryRequest,
  RegistryResponse,
  RunSubmission,
  SubmitRunResponse,
  VoteRequest,
  VoteResponse,
} from '../../shared/api';

const API_BASE = '/api';
const DEFAULT_TIMEOUT_MS = 8_000;
const JSON_HEADERS = { 'content-type': 'application/json' } as const;

/** Why a request failed, coarse enough for callers to branch on. */
export type ApiErrorKind = 'network' | 'timeout' | 'http' | 'parse';

export type ApiClientError = {
  kind: ApiErrorKind;
  message: string;
  /** HTTP status, present for `http`/`parse` failures. */
  status?: number;
};

/** Discriminated transport result. Callers must handle `ok: false` and render
 *  a RETRY affordance when `retryable` is true — they must never white-screen. */
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiClientError; retryable: boolean };

type RequestOptions = {
  method?: string;
  /** Pre-serialized JSON body; when present the JSON content-type is set. */
  body?: string;
  timeoutMs?: number;
};

function failure(error: ApiClientError, retryable: boolean): ApiResult<never> {
  return { ok: false, error, retryable };
}

/** 429 and 5xx are transient; other 4xx are the caller's fault and permanent. */
function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

function isApiError(value: unknown): value is { status: 'error'; message: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { status?: unknown }).status === 'error' &&
    typeof (value as { message?: unknown }).message === 'string'
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return isRecord(value) && Object.values(value).every((entry) => typeof entry === 'string');
}

function isDailyResponse(value: unknown): value is DailyResponse {
  if (!isRecord(value) || !isRecord(value.sectorDef)) return false;
  const sector = value.sectorDef;
  return (
    typeof value.date === 'string' &&
    typeof value.serverTime === 'string' &&
    typeof sector.date === 'string' &&
    typeof sector.seed === 'number' &&
    typeof sector.code === 'string' &&
    typeof sector.name === 'string' &&
    Array.isArray(sector.elements) &&
    sector.elements.every((element) => typeof element === 'string') &&
    Array.isArray(sector.voteOptions) &&
    sector.voteOptions.length === 2 &&
    sector.voteOptions.every((option) => typeof option === 'string') &&
    isRecord(sector.routes) &&
    isRecord(sector.medalTimes) &&
    typeof sector.medalTimes.gold === 'number' &&
    typeof sector.medalTimes.silver === 'number' &&
    typeof sector.medalTimes.bronze === 'number' &&
    typeof sector.oneHullSunday === 'boolean' &&
    typeof sector.mirrorMonday === 'boolean' &&
    isStringRecord(value.userDayState) &&
    isStringRecord(value.profile) &&
    isStringRecord(value.voteState) &&
    Array.isArray(value.podiumGhostRefs) &&
    Array.isArray(value.squadron) &&
    Array.isArray(value.yesterdayPodium)
  );
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/** The single fetch wrapper. Applies the timeout, normalizes every failure
 *  mode into a typed `ApiResult`, and never throws. */
async function request<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
  const { method = 'GET', body, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      signal: controller.signal,
      ...(body === undefined ? {} : { body, headers: JSON_HEADERS }),
    });
  } catch (cause) {
    const aborted = cause instanceof DOMException && cause.name === 'AbortError';
    return aborted
      ? failure({ kind: 'timeout', message: `Request timed out after ${timeoutMs}ms` }, true)
      : failure({ kind: 'network', message: errorMessage(cause) }, true);
  } finally {
    clearTimeout(timer);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (cause) {
    return failure({ kind: 'parse', status: response.status, message: errorMessage(cause) }, false);
  }

  if (!response.ok) {
    const message = isApiError(payload) ? payload.message : `HTTP ${response.status}`;
    return failure({ kind: 'http', status: response.status, message }, isRetryableStatus(response.status));
  }

  return { ok: true, data: payload as T };
}

// ─── One function per endpoint (SPEC v2 §8) ────────────────────────────────

/** GET /api/daily */
export async function getDaily(): Promise<ApiResult<DailyResponse>> {
  const result = await request<unknown>('/daily');
  if (!result.ok) return result;
  if (!isDailyResponse(result.data)) {
    return failure(
      { kind: 'parse', status: 200, message: 'Malformed daily response' },
      false,
    );
  }
  return { ok: true, data: result.data };
}

/** POST /api/submit-run */
export function submitRun(submission: RunSubmission): Promise<ApiResult<SubmitRunResponse>> {
  return request<SubmitRunResponse>('/submit-run', {
    method: 'POST',
    body: JSON.stringify(submission),
  });
}

/** GET /api/ghost/:code */
export function getGhost(code: string): Promise<ApiResult<GhostResponse>> {
  return request<GhostResponse>(`/ghost/${encodeURIComponent(code)}`);
}

/** POST /api/ghost/export */
export function exportGhost(): Promise<ApiResult<GhostExportResponse>> {
  return request<GhostExportResponse>('/ghost/export', { method: 'POST' });
}

/** POST /api/ghost/claim */
export function claimGhost(payload: GhostClaimRequest): Promise<ApiResult<GhostClaimResponse>> {
  return request<GhostClaimResponse>('/ghost/claim', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** POST /api/vote */
export function vote(payload: VoteRequest): Promise<ApiResult<VoteResponse>> {
  return request<VoteResponse>('/vote', { method: 'POST', body: JSON.stringify(payload) });
}

/** POST /api/registry */
export function register(payload: RegistryRequest): Promise<ApiResult<RegistryResponse>> {
  return request<RegistryResponse>('/registry', { method: 'POST', body: JSON.stringify(payload) });
}

/** GET /api/leaderboard */
export function getLeaderboard(query: LeaderboardQuery = {}): Promise<ApiResult<LeaderboardResponse>> {
  const params = new URLSearchParams();
  if (query.board !== undefined) params.set('board', query.board);
  if (query.route !== undefined) params.set('route', query.route);
  const qs = params.toString();
  return request<LeaderboardResponse>(`/leaderboard${qs ? `?${qs}` : ''}`);
}
