import { act, renderHook } from '@testing-library/react';
import { createQueryWrapper, createTestQueryClient } from '../../../utils/testQueryClient';
import { useRefreshConfigurationMutation } from './useRefreshConfigurationMutation';

const mockListLocationsAndEndpoints = jest.fn();
jest.mock('../../../next-architecture/ui/LocationsEndpointsAdapterProvider', () => ({
  useLocationsEndpointsAdapter: () => ({ listLocationsAndEndpoints: mockListLocationsAndEndpoints }),
}));

describe('useRefreshConfigurationMutation', () => {
  it('refetches the locations and invalidates the accounts', async () => {
    const queryClient = createTestQueryClient();
    const invalidateQueries = jest.spyOn(queryClient, 'invalidateQueries');
    mockListLocationsAndEndpoints.mockResolvedValue({ locations: [{ name: 'crr-location' }], endpoints: [] });

    const { result } = renderHook(() => useRefreshConfigurationMutation(), {
      wrapper: createQueryWrapper(queryClient),
    });
    await act(() => result.current.mutateAsync());

    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['WebIdentityRoles'] });
    expect(queryClient.getQueryData(['locationsEndpoints'])).toEqual({
      locations: [{ name: 'crr-location' }],
      endpoints: [],
    });
  });
});
