import {
  type InfiniteData,
  type QueryFunctionContext,
  type QueryKey,
  type QueryObserverOptions,
  type UseInfiniteQueryOptions,
  useInfiniteQuery,
} from '@tanstack/react-query';
import { DateTime } from 'luxon';
import { useEffect, useRef, useState } from 'react';
import { useAccessToken } from '../next-architecture/ui/AuthProvider';
import type { LoadStatus } from './queryStatus';

export type AWS_PAGINATED_ENTITIES<ENTITY> =
  | { data: undefined; status: 'idle'; firstPageStatus: 'idle' }
  | { data: ENTITY[] | undefined; status: 'error'; firstPageStatus: 'success' | 'error' }
  | { data: undefined; status: 'loading'; firstPageStatus: 'loading' }
  | { data: ENTITY[]; status: 'loading'; firstPageStatus: 'success' }
  | { data: ENTITY[]; status: 'success'; firstPageStatus: 'success' };

export type AWS_PAGINATED_QUERY<
  API_RESPONSE extends MARKER_TYPE,
  ENTITY,
  TError = unknown,
  MARKER_TYPE = { Marker?: string } | undefined,
> = {
  queryFn: (context: QueryFunctionContext, marker?: MARKER_TYPE) => Promise<API_RESPONSE>;
  onUnmountOrSettled?: (data: ENTITY[] | undefined, error: TError | null | { message: string } | unknown) => void;
  onPageSuccess?: (data: ENTITY[]) => void;
  getNextPageParam?: (lastPage: API_RESPONSE) => MARKER_TYPE | undefined;
} & Omit<QueryObserverOptions<API_RESPONSE, TError>, 'queryFn'>;

export const useAwsPaginatedEntities = <
  API_RESPONSE extends MARKER_TYPE,
  ENTITY,
  TError = unknown,
  MARKER_TYPE = { Marker?: string } | undefined,
>(
  reactQueryOptions: AWS_PAGINATED_QUERY<API_RESPONSE, ENTITY, TError, MARKER_TYPE> & {
    additionalDepsToUpdateQueryFn?: unknown[];
  },
  getEntitiesFromResult: (data: API_RESPONSE) => ENTITY[],
  preventNextPagesRetrieval = false,
): AWS_PAGINATED_ENTITIES<ENTITY> => {
  if (!reactQueryOptions.getNextPageParam) {
    reactQueryOptions.getNextPageParam = (lastPage: MARKER_TYPE) =>
      ((lastPage as { Marker?: string })?.Marker
        ? { Marker: (lastPage as { Marker?: string }).Marker }
        : undefined) as MARKER_TYPE;
  }

  const [status, setStatus] = useState<LoadStatus>('idle');
  const [firstPageStatus, setFirstPageStatus] = useState<LoadStatus>('idle');

  const optionsRef = useRef(reactQueryOptions);
  optionsRef.current = reactQueryOptions;

  useEffect(() => {
    return () => {
      optionsRef.current.onUnmountOrSettled?.(undefined, {
        message: 'Unmounted',
      });
    };
  }, []);

  /**
   * This is a workaround to ensure that the token is always up to date
   * when the queryFn is called. This is necessary because the token is
   * refreshed in the queryFn closure.
   */
  const token = useAccessToken();
  const ref = useRef(reactQueryOptions.queryFn);
  useEffect(() => {
    ref.current = reactQueryOptions?.queryFn;
  }, [token, ...(reactQueryOptions.additionalDepsToUpdateQueryFn || [])]);
  //--------------------------------------------------------------------

  const query = useInfiniteQuery<API_RESPONSE, TError, InfiniteData<API_RESPONSE>, QueryKey, MARKER_TYPE | undefined>({
    ...(reactQueryOptions as unknown as Omit<
      UseInfiniteQueryOptions<API_RESPONSE, TError, InfiniteData<API_RESPONSE>, QueryKey, MARKER_TYPE | undefined>,
      'queryFn' | 'getNextPageParam' | 'initialPageParam'
    >),
    queryFn: (ctx) => ref.current(ctx, ctx.pageParam as MARKER_TYPE),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => reactQueryOptions.getNextPageParam?.(lastPage),
  });
  const { data, error, hasNextPage, fetchNextPage, isFetchingNextPage } = query;
  // The status this helper reports keeps a disabled query that never fetched apart from a first fetch in flight.
  const internalStatus: LoadStatus =
    query.status === 'pending' ? (query.fetchStatus === 'idle' ? 'idle' : 'loading') : query.status;

  const pageIndex = data?.pageParams?.length || 0;
  const entities = data?.pages?.flatMap((page) => getEntitiesFromResult(page));
  const entitiesRef = useRef(entities);
  entitiesRef.current = entities;

  useEffect(() => {
    if (pageIndex === 0 || (pageIndex === 1 && internalStatus === 'success')) {
      setFirstPageStatus(internalStatus);
    }
  }, [internalStatus, pageIndex]);

  useEffect(() => {
    const { onPageSuccess, onUnmountOrSettled } = optionsRef.current;
    if (internalStatus === 'idle' || internalStatus === 'loading' || internalStatus === 'error') {
      setStatus(internalStatus);
      if (internalStatus === 'error') {
        onUnmountOrSettled?.(entitiesRef.current, error);
      }
    } else if (!hasNextPage && !isFetchingNextPage) {
      setStatus('success');
      onPageSuccess?.(entitiesRef.current || []);
      onUnmountOrSettled?.(entitiesRef.current, null);
      setFirstPageStatus('success'); //ensure firstPageStatus is success when loading data from the cache
    } else if (!isFetchingNextPage) {
      onPageSuccess?.(entitiesRef.current || []);
      if (!preventNextPagesRetrieval) {
        // Only from this effect, once the previous page landed: TanStack Query v5 cancels an in-flight page
        // request when fetchNextPage is called again, so a second call would request the same page twice.
        fetchNextPage({ cancelRefetch: false });
      }
    }
  }, [internalStatus, hasNextPage, fetchNextPage, isFetchingNextPage, error, preventNextPagesRetrieval]);

  return {
    data: entities,
    status,
    firstPageStatus,
  } as AWS_PAGINATED_ENTITIES<ENTITY>;
};

type AccessKeyObject = {
  accessKey: string;
  createdOn: string;
  status: string;
};

export const useAccessKeyOutdatedStatus = (accessKeyObject: AccessKeyObject) => {
  // We consider if the access key was created 300 days ago is bad practice.
  // Return the hardcoded alert for the moment, later on we should retrieve it from AlertManager.
  const outDatedAccessMsg = 'This access key has been generated more than 300 days ago. Please consider change it';
  const OUTDATED_DAYS = 300;
  const createdDate = DateTime.fromISO(accessKeyObject.createdOn);
  const currentDate = DateTime.now();
  const diffInDays = currentDate.diff(createdDate, 'days');
  const days = Math.floor(diffInDays.toObject().days || 0);

  if (days > OUTDATED_DAYS) {
    return outDatedAccessMsg;
  } else {
    return '';
  }
};
