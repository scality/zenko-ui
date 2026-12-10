import { toLoadStatus } from './queryStatus';

describe('toLoadStatus', () => {
  it('keeps react-query 3 statuses unchanged', () => {
    expect(toLoadStatus({ status: 'idle' })).toBe('idle');
    expect(toLoadStatus({ status: 'loading' })).toBe('loading');
    expect(toLoadStatus({ status: 'success' })).toBe('success');
    expect(toLoadStatus({ status: 'error' })).toBe('error');
  });

  it('reports a v5 disabled query that never fetched as idle', () => {
    expect(toLoadStatus({ status: 'pending', fetchStatus: 'idle' })).toBe('idle');
  });

  it('reports a v5 first fetch in flight as loading', () => {
    expect(toLoadStatus({ status: 'pending', fetchStatus: 'fetching' })).toBe('loading');
  });

  it('reports a v5 pending status without fetchStatus as loading', () => {
    expect(toLoadStatus({ status: 'pending' })).toBe('loading');
  });
});
