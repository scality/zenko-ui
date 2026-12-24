import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { queryClient, Wrapper } from '../../utils/testUtil';
import { DeleteEndpoint } from '../DeleteEndpoint';

const mockDeleteEndpoint = jest.fn();

jest.mock('../../../js/mutations', () => ({
  useWaitForRunningConfigurationVersionToBeUpdated: () => ({
    setReferenceVersion: ({ onRefTaken }: { onRefTaken: () => void }) => onRefTaken(),
    waitForRunningConfigurationVersionToBeUpdated: jest.fn(),
    status: 'idle',
  }),
}));
jest.mock('../../ManagementProvider', () => ({
  useManagementClient: () => ({ setToken: jest.fn(), deleteConfigurationOverlayEndpoint: mockDeleteEndpoint }),
}));

describe('DeleteEndpoint', () => {
  it('refreshes the data services once one is deleted', async () => {
    mockDeleteEndpoint.mockResolvedValue({});
    const invalidateQueries = jest.spyOn(queryClient, 'invalidateQueries');
    render(
      <Wrapper>
        <DeleteEndpoint hostname="s3.example.com" disabled={false} />
      </Wrapper>,
    );

    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['locationsEndpoints'] }));
    expect(mockDeleteEndpoint).toHaveBeenCalledWith('s3.example.com', expect.anything());
    invalidateQueries.mockRestore();
  });
});
