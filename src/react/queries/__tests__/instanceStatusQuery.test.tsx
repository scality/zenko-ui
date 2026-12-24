import { renderHook, waitFor } from '@testing-library/react';
import { createQueryWrapper } from '../../utils/testQueryClient';
import { useInstanceStatusQuery } from '../instanceStatusQuery';

const mockHandleClientError = jest.fn();
const mockGetLatestInstanceStatus = jest.fn();

jest.mock('@scality/module-federation', () => ({
  useShellHooks: () => ({ useAuth: () => ({ getToken: () => Promise.resolve('token') }) }),
}));
jest.mock('../../ErrorProvider', () => ({
  useErrorHandler: () => ({ handleClientError: mockHandleClientError }),
}));
jest.mock('../../ManagementProvider', () => ({
  useManagementClient: () => ({ setToken: jest.fn(), getLatestInstanceStatus: mockGetLatestInstanceStatus }),
}));
jest.mock('../../next-architecture/ui/AuthProvider', () => ({
  useInstanceId: () => 'instance-id',
}));

describe('useInstanceStatusQuery', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHandleClientError.mockReset();
  });

  it('reports a failed fetch once to the client error handler', async () => {
    const error = new Error('status unavailable');
    mockGetLatestInstanceStatus.mockRejectedValue(error);

    const { result, rerender } = renderHook(() => useInstanceStatusQuery(), { wrapper: createQueryWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
    rerender();
    expect(mockHandleClientError).toHaveBeenCalledTimes(1);
    expect(mockHandleClientError).toHaveBeenCalledWith(error);
  });

  it('keeps rendering when the error handler rethrows a failure it does not handle', async () => {
    const error = Object.assign(new Error('Internal Server Error'), { status: 500 });
    mockHandleClientError.mockImplementation((e) => {
      throw e;
    });
    mockGetLatestInstanceStatus.mockRejectedValue(error);

    const { result } = renderHook(() => useInstanceStatusQuery(), { wrapper: createQueryWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(mockHandleClientError).toHaveBeenCalledWith(error);
  });

  it('reports a failed fetch to the onError option instead when given', async () => {
    const onError = jest.fn();
    mockGetLatestInstanceStatus.mockRejectedValue(new Error('status unavailable'));

    const { result } = renderHook(() => useInstanceStatusQuery({ onError }), { wrapper: createQueryWrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(onError).toHaveBeenCalledTimes(1);
    expect(mockHandleClientError).not.toHaveBeenCalled();
  });

  it('does not report a successful fetch', async () => {
    mockGetLatestInstanceStatus.mockResolvedValue({ metrics: {} });

    const { result } = renderHook(() => useInstanceStatusQuery(), { wrapper: createQueryWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockHandleClientError).not.toHaveBeenCalled();
  });
});
