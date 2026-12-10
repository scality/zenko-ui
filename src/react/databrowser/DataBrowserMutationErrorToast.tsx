import { useToast } from '@scality/core-ui';
import { isEnhancedS3Error } from '@scality/data-browser-library';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

/**
 * Toasts the failures of the data browser library's mutations. The library raises that toast from its own
 * client's mutation cache, which it skips when handed the host client; its mutations are the ones that fail
 * with an enhanced S3 error. Remove with the data-browser-library release that toasts from its mutation
 * hooks (DBR-82), or every failure toasts twice.
 */
export const DataBrowserMutationErrorToast = () => {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  useEffect(
    () =>
      queryClient.getMutationCache().subscribe((event) => {
        if (event.type !== 'updated' || event.action.type !== 'error') {
          return;
        }
        const { error } = event.action;
        if (!isEnhancedS3Error(error) || event.mutation.meta?.suppressGlobalError === true) {
          return;
        }
        showToast({ open: true, status: 'error', message: error.message });
      }),
    [queryClient, showToast],
  );

  return null;
};
