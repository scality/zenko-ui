import { renderHook } from '@testing-library/react';
import { useSettledError } from '../queryStatus';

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
});
