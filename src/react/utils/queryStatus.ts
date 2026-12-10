import { useRef } from 'react';

export type LoadStatus = 'idle' | 'loading' | 'success' | 'error';

/**
 * True while a query has no result yet: react-query 3 reports that as `idle` (disabled) or `loading`,
 * TanStack Query v5 as `pending`. Remove with the switch to v5, where the app reads `pending` directly.
 */
export const isAwaitingData = (status: string): boolean =>
  status === 'idle' || status === 'loading' || status === 'pending';

/**
 * Reads a result from react-query 3 or v5, including the hooks the shared libraries expose to this app, which
 * move to v5 on their own release schedule. v5 reports both "disabled, never fetched" and "first fetch in
 * flight" as `pending`; `fetchStatus` tells them apart, and without it `pending` counts as loading. Remove once
 * the shared library hooks return v5 statuses (HD-4792, ARTESCA-18903).
 */
export const toLoadStatus = ({
  status,
  fetchStatus,
}: {
  status: string;
  fetchStatus?: 'fetching' | 'paused' | 'idle';
}): LoadStatus => {
  if (status === 'pending') {
    return fetchStatus === 'idle' ? 'idle' : 'loading';
  }
  return status as LoadStatus;
};

/**
 * The query's last failure, kept while it refetches. TanStack Query v5 clears `error` when a query with no data
 * starts a new fetch (v3 kept it until a success), so a failure the UI must keep showing would vanish on every
 * refetch; `errorUpdatedAt > dataUpdatedAt` says the last settled fetch failed. Failures are kept per `key`, so
 * switching queries never shows another query's failure.
 */
export const useSettledError = <TError>(
  {
    error,
    errorUpdatedAt,
    dataUpdatedAt,
  }: {
    error: TError | null;
    errorUpdatedAt: number;
    dataUpdatedAt: number;
  },
  key: string,
): TError | null => {
  const lastErrors = useRef(new Map<string, TError>());
  if (error) {
    lastErrors.current.set(key, error);
  }
  return errorUpdatedAt > dataUpdatedAt ? (error ?? lastErrors.current.get(key) ?? null) : error;
};
