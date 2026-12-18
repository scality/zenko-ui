import { renderHook, waitFor } from '@testing-library/react';
import { type ReactNode, StrictMode } from 'react';
import { useAwsPaginatedEntities } from '../IAMhooks';
import { createQueryWrapper } from '../testQueryClient';

jest.mock('../../next-architecture/ui/AuthProvider', () => ({
  useAccessToken: () => 'token',
}));

type Page = { Users: string[]; Marker?: string };

const secondPageRequests = (queryFn: jest.Mock) =>
  queryFn.mock.calls.filter(([, marker]) => marker?.Marker === 'page-2').length;

// StrictMode runs effects twice, as a re-render would: the next page must still be requested once.
const renderPaginated = (queryFn: jest.Mock, options: { onPageSuccess?: jest.Mock } = {}) => {
  const QueryWrapper = createQueryWrapper();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <StrictMode>
      <QueryWrapper>{children}</QueryWrapper>
    </StrictMode>
  );
  return renderHook(
    () =>
      useAwsPaginatedEntities<Page, string>(
        { queryKey: ['paginatedUsers'], queryFn, onPageSuccess: options.onPageSuccess },
        (page) => page.Users,
      ),
    { wrapper },
  );
};

describe('useAwsPaginatedEntities', () => {
  it('requests the next page once and returns the entities of every page', async () => {
    const queryFn = jest.fn((_ctx, marker?: { Marker?: string }) =>
      Promise.resolve<Page>(marker?.Marker ? { Users: ['carol'] } : { Users: ['alice', 'bob'], Marker: 'page-2' }),
    );

    const { result } = renderPaginated(queryFn);

    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(result.current.data).toEqual(['alice', 'bob', 'carol']);
    expect(secondPageRequests(queryFn)).toBe(1);
  });

  it('reports the first page as loaded while the next pages load', async () => {
    let releaseSecondPage: (page: Page) => void = () => {};
    const queryFn = jest.fn((_ctx, marker?: { Marker?: string }) =>
      marker?.Marker
        ? new Promise<Page>((resolve) => {
            releaseSecondPage = resolve;
          })
        : Promise.resolve<Page>({ Users: ['alice'], Marker: 'page-2' }),
    );

    const { result } = renderPaginated(queryFn);

    await waitFor(() => expect(result.current.firstPageStatus).toBe('success'));
    expect(result.current.status).toBe('loading');

    releaseSecondPage({ Users: ['bob'] });
    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(secondPageRequests(queryFn)).toBe(1);
  });

  it('reports a failed page as an error', async () => {
    const queryFn = jest.fn(() => Promise.reject(new Error('AccessDenied')));

    const { result } = renderPaginated(queryFn);

    await waitFor(() => expect(result.current.status).toBe('error'));
  });
});
