import { useShellHooks } from '@scality/module-federation';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import type { InlineResponse200 } from '../../js/managementClient/api';
import type { ApiError } from '../../types/actions';
import type { BucketList, Capabilities } from '../../types/stats';
import { notFalsyTypeGuard } from '../../types/typeGuards';
import { useErrorHandler } from '../ErrorProvider';
import { useManagementClient } from '../ManagementProvider';
import { useInstanceId } from '../next-architecture/ui/AuthProvider';

export const INSTANCE_STATUS_QUERY_KEY = 'instanceStatus';

/** Module-level so it spans consumers: every consumer of the cached query receives the same error object. */
const reportedErrors = new WeakSet<object>();

type InstanceStatusQueryOptions = {
  refetchInterval?: number | false;
  enabled?: boolean;
  onError?: (error: ApiError) => void;
};

/**
 * Base hook for fetching instance status.
 * Shared by all components that need instance status data.
 */
export const useInstanceStatusQuery = (options?: InstanceStatusQueryOptions) => {
  const managementClient = useManagementClient();
  const instanceId = useInstanceId();
  const { useAuth } = useShellHooks();
  const { getToken } = useAuth();
  const { handleClientError } = useErrorHandler();

  const onErrorRef = useRef(options?.onError ?? handleClientError);
  onErrorRef.current = options?.onError ?? handleClientError;

  const query = useQuery<InlineResponse200, ApiError>({
    queryKey: [INSTANCE_STATUS_QUERY_KEY, instanceId],
    queryFn: async () => {
      const client = notFalsyTypeGuard(managementClient);
      client.setToken(await getToken());
      return client.getLatestInstanceStatus(instanceId);
    },
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    // When polling is enabled (refetchInterval set), use staleTime: 0 to force fresh data
    // Otherwise use 30s staleTime for normal caching
    staleTime: options?.refetchInterval ? 0 : 30_000,
    refetchInterval: options?.refetchInterval,
    enabled: options?.enabled,
  });

  useEffect(() => {
    const { error } = query;
    if (!error) {
      return;
    }
    if (typeof error === 'object') {
      if (reportedErrors.has(error)) {
        return;
      }
      reportedErrors.add(error);
    }
    try {
      onErrorRef.current(error);
    } catch (e) {
      // The client error handler rethrows what it does not handle; thrown from an effect, that would reach the
      // app-wide error boundary. The failure stays on the query's status, which the callers display.
      console.error(e);
    }
  }, [query.error]);

  return query;
};

/**
 * Hook to get bucket list from instance status.
 * Uses useMemo to stabilize reference across re-renders.
 */
export const useBucketList = () => {
  const { data, status, isFetching, error } = useInstanceStatusQuery();
  const rawBucketList = data?.metrics?.['item-counts']?.bucketList as BucketList | undefined;

  const bucketList = useMemo((): BucketList => {
    return rawBucketList || [];
  }, [JSON.stringify(rawBucketList)]);

  return { bucketList, status, isFetching, error };
};

/**
 * Hook to get instance capabilities.
 * Uses useMemo to stabilize reference across re-renders.
 */
export const useCapabilities = () => {
  const { data, status, error } = useInstanceStatusQuery();
  const rawCapabilities = data?.state?.capabilities;

  const capabilities = useMemo(() => {
    return rawCapabilities as Capabilities | undefined;
  }, [JSON.stringify(rawCapabilities)]);

  return { capabilities, status, error };
};
