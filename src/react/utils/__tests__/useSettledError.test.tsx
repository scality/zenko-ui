import { useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useSettledError } from '../queryStatus';
import { createQueryWrapper } from '../testQueryClient';

type QueryState = { error: Error | null; errorUpdatedAt: number; dataUpdatedAt: number };

const failedAt = (error: Error, at: number): QueryState => ({ error, errorUpdatedAt: at, dataUpdatedAt: 0 });
const refetchingAfterFailureAt = (at: number): QueryState => ({ error: null, errorUpdatedAt: at, dataUpdatedAt: 0 });

const renderSettledError = (initial: { query: QueryState; key: string }) =>
  renderHook(({ query, key }) => useSettledError(query, key), { initialProps: initial });

describe('useSettledError', () => {
  it('keeps the last failure while the query refetches', () => {
    const failure = new Error('AccessDenied');
    const { result, rerender } = renderSettledError({ query: failedAt(failure, 1), key: 'bucket-a' });

    rerender({ query: refetchingAfterFailureAt(1), key: 'bucket-a' });

    expect(result.current).toBe(failure);
  });

  it('never shows the failure of another query', () => {
    const { result, rerender } = renderSettledError({ query: failedAt(new Error('AccessDenied'), 1), key: 'bucket-a' });

    rerender({ query: refetchingAfterFailureAt(2), key: 'bucket-b' });

    expect(result.current).toBeNull();
  });

  it('drops the failure once a fetch succeeds', () => {
    const { result, rerender } = renderSettledError({ query: failedAt(new Error('AccessDenied'), 1), key: 'bucket-a' });

    rerender({ query: { error: null, errorUpdatedAt: 1, dataUpdatedAt: 2 }, key: 'bucket-a' });

    expect(result.current).toBeNull();
  });

  it('covers a real query, whose error TanStack Query v5 clears during the refetch', async () => {
    const failure = new Error('AccessDenied');
    let settleRefetch: (value: string) => void = () => {};
    const queryFn = jest
      .fn()
      .mockRejectedValueOnce(failure)
      .mockImplementationOnce(
        () =>
          new Promise<string>((resolve) => {
            settleRefetch = resolve;
          }),
      );
    const { result } = renderHook(
      () => {
        const query = useQuery({ queryKey: ['objectLock'], queryFn, retry: false });
        return { query, settledError: useSettledError(query, 'objectLock') };
      },
      { wrapper: createQueryWrapper() },
    );
    await waitFor(() => expect(result.current.query.isError).toBe(true));

    act(() => {
      result.current.query.refetch();
    });
    await waitFor(() => expect(result.current.query.isFetching).toBe(true));

    expect(result.current.query.error).toBeNull();
    expect(result.current.settledError).toBe(failure);

    await act(async () => settleRefetch('Enabled'));
    await waitFor(() => expect(result.current.query.isSuccess).toBe(true));
    expect(result.current.settledError).toBeNull();
  });
});
