import { ToastProvider } from '@scality/core-ui';
import { EnhancedS3Error, type ErrorCategory } from '@scality/data-browser-library';
import { useMutation } from '@tanstack/react-query';
import { act, render, renderHook, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { createQueryWrapper, createTestQueryClient } from '../../utils/testQueryClient';
import { theme } from '../../utils/testUtil';
import { DataBrowserMutationErrorToast } from '../DataBrowserMutationErrorToast';

const failWith = async (error: Error, meta?: Record<string, unknown>) => {
  const queryClient = createTestQueryClient();
  const QueryWrapper = createQueryWrapper(queryClient);
  render(
    <ThemeProvider theme={theme}>
      <QueryWrapper>
        <ToastProvider>
          <DataBrowserMutationErrorToast />
        </ToastProvider>
      </QueryWrapper>
    </ThemeProvider>,
  );
  const { result } = renderHook(() => useMutation({ mutationFn: () => Promise.reject(error), meta }), {
    wrapper: QueryWrapper,
  });
  await act(async () => {
    await result.current.mutateAsync().catch(() => {});
  });
};

describe('DataBrowserMutationErrorToast', () => {
  it('toasts a failed data browser mutation', async () => {
    await failWith(
      new EnhancedS3Error(
        'Could not delete the object',
        'AccessDenied',
        'AUTHORIZATION' as ErrorCategory,
        new Error('S3'),
      ),
    );

    expect(await screen.findByText('Could not delete the object')).toBeInTheDocument();
  });

  it("leaves the failures of the app's own mutations to the app", async () => {
    await failWith(new Error('Could not create the account'));

    expect(screen.queryByText('Could not create the account')).not.toBeInTheDocument();
  });

  it('stays silent when the mutation asks to suppress the global error', async () => {
    await failWith(
      new EnhancedS3Error('Bucket is not empty', 'BucketNotEmpty', 'AUTHORIZATION' as ErrorCategory, new Error('S3')),
      {
        suppressGlobalError: true,
      },
    );

    expect(screen.queryByText('Bucket is not empty')).not.toBeInTheDocument();
  });
});
