import type { ApiResult } from '../net/api';

type ApiFailure = Extract<ApiResult<unknown>, { ok: false }>;

export type EntryFailurePanel = {
  label: 'UPLINK LOST' | 'SESSION EXPIRED';
  detail: string;
  actionLabel: 'RETRY' | 'REFRESH';
  action: 'retry' | 'refresh';
};

/** Tactical entry-screen treatment for normalized API failures. */
export function entryFailurePanel(failure: ApiFailure, resource = 'DAILY SECTOR'): EntryFailurePanel {
  if (failure.error.status === 401) {
    return {
      label: 'SESSION EXPIRED',
      detail: 'REFRESH TO RECONNECT',
      actionLabel: 'REFRESH',
      action: 'refresh',
    };
  }
  if (failure.error.kind === 'parse') {
    return {
      label: 'UPLINK LOST',
      detail: `INVALID ${resource} DATA`,
      actionLabel: 'REFRESH',
      action: 'refresh',
    };
  }
  return {
    label: 'UPLINK LOST',
    detail: `${resource} UNAVAILABLE`,
    actionLabel: 'RETRY',
    action: 'retry',
  };
}
