import { useToast } from '@scality/core-ui';
import { usePutObject } from '@scality/data-browser-library';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { NewWrapper } from '../../../utils/testUtil';
import { VeeamCapacityModal } from './VeeamCapacityModal';

const mockUsePutObject = usePutObject as jest.Mock;
const mockMutate = jest.fn();
const bucketName = 'test-bucket';

describe('VeeamCapacityModal', () => {
  const selectors = {
    modalTitle: () => screen.getByText('Edit repository capacity'),
    editBtn: () => screen.getByLabelText('Edit repository capacity'),
    cancelBtn: () => screen.getByText('Cancel'),
    editModalBtn: () => screen.getByRole('button', { name: 'Confirm' }),
    capacityInput: () => screen.getByRole('spinbutton', { name: /Repository capacity/ }),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUsePutObject.mockReturnValue({
      mutate: jest.fn(),
      mutateAsync: mockMutate.mockImplementation(async (_, options) => {
        if (options?.onSuccess) {
          options.onSuccess();
        }
      }),
      status: 'idle',
      isIdle: true,
      isLoading: false,
      isSuccess: false,
      isError: false,
      data: undefined,
      error: null,
      reset: jest.fn(),
    });

    render(<VeeamCapacityModal bucketName={bucketName} maxCapacity={114748364800} status={'success'} />, {
      wrapper: NewWrapper(),
    });
  });

  it('should render the modal', () => {
    fireEvent.click(selectors.editBtn());
    expect(selectors.modalTitle()).toBeInTheDocument();
  });

  it('should enable confirm button when value is valid', async () => {
    await userEvent.click(selectors.editBtn());

    await userEvent.clear(selectors.capacityInput());
    expect(selectors.editModalBtn()).toBeDisabled();
    await userEvent.type(selectors.capacityInput(), '2.2');

    expect(selectors.editModalBtn()).toBeEnabled();
  });

  it('should call mutate with correct XML when confirm button is clicked', async () => {
    fireEvent.click(selectors.editBtn());
    fireEvent.change(selectors.capacityInput(), { target: { value: '200' } });

    await waitFor(async () => {
      expect(selectors.editModalBtn()).toBeEnabled();
    });
    fireEvent.click(selectors.editModalBtn());

    await waitFor(async () => {
      expect(mockMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          Bucket: bucketName,
          Body: '<?xml version="1.0" encoding="utf-8" ?><CapacityInfo><Capacity>214748364800</Capacity><Available>0</Available><Used>0</Used></CapacityInfo>',
          ContentType: 'text/xml',
        }),
        expect.any(Object),
      );
    });
  });
  it('should disable confirm while the capacity is being saved', async () => {
    mockUsePutObject.mockReturnValue({ ...mockUsePutObject(), isPending: true });
    await userEvent.click(selectors.editBtn());

    await userEvent.clear(selectors.capacityInput());
    await userEvent.type(selectors.capacityInput(), '2.2');

    expect(selectors.editModalBtn()).toBeDisabled();
  });

  it('should validate capacity value correctly : number less than 1', async () => {
    const user = userEvent.setup();
    await user.click(selectors.editBtn());
    await waitFor(() => {
      expect(selectors.modalTitle()).toBeInTheDocument();
    });

    const capacityInput = selectors.capacityInput();
    await user.clear(capacityInput);
    await user.type(capacityInput, '0');

    await waitFor(
      () => {
        expect(selectors.editModalBtn()).toBeDisabled();
        expect(screen.getByText(/"capacity" must be greater than or equal to 1/i)).toBeInTheDocument();
      },
      { timeout: 3000 },
    );
  });
  it('should validate capacity value correctly : number greater than 1024', async () => {
    fireEvent.click(selectors.editBtn());
    fireEvent.change(selectors.capacityInput(), { target: { value: '1025' } });

    await waitFor(async () => {
      expect(selectors.editModalBtn()).toBeDisabled();
      expect(screen.getByText(/"capacity" must be less than or equal to 1024/i)).toBeInTheDocument();
    });
  });
  it('should validate capacity value correctly : number with more than 2 decimals', async () => {
    fireEvent.click(selectors.editBtn());
    fireEvent.change(selectors.capacityInput(), {
      target: { value: '12.345' },
    });

    await waitFor(async () => {
      expect(selectors.editModalBtn()).toBeDisabled();
      expect(screen.getByText(/"capacity" must have at most 2 decimals/i)).toBeInTheDocument();
    });
  });
  it('should validate capacity value correctly : number is required', async () => {
    fireEvent.click(selectors.editBtn());
    fireEvent.change(selectors.capacityInput(), {
      target: { value: '' },
    });

    await waitFor(async () => {
      expect(selectors.editModalBtn()).toBeDisabled();
      expect(screen.getByText(/"capacity" must be a number/i)).toBeInTheDocument();
    });
  });

  it('should call onCapacityUpdated after successful mutation', async () => {
    cleanup();
    const onCapacityUpdated = jest.fn();

    render(
      <VeeamCapacityModal
        bucketName={bucketName}
        maxCapacity={114748364800}
        status={'success'}
        onCapacityUpdated={onCapacityUpdated}
      />,
      { wrapper: NewWrapper() },
    );

    fireEvent.click(selectors.editBtn());
    fireEvent.change(selectors.capacityInput(), { target: { value: '200' } });

    await waitFor(() => {
      expect(selectors.editModalBtn()).toBeEnabled();
    });
    fireEvent.click(selectors.editModalBtn());

    await waitFor(() => {
      expect(onCapacityUpdated).toHaveBeenCalledWith(214748364800);
    });
  });

  it('should display error toast if mutation failed', async () => {
    mockMutate.mockImplementation(async (_, options) => {
      const error = new Error('The specified bucket does not exist.');
      if (options?.onError) {
        options.onError(error);
      }
      throw error;
    });

    fireEvent.click(selectors.editBtn());
    fireEvent.change(selectors.capacityInput(), { target: { value: '200' } });

    await waitFor(async () => {
      expect(selectors.editModalBtn()).toBeEnabled();
    });
    fireEvent.click(selectors.editModalBtn());

    await waitFor(async () => {
      expect(
        screen.getByText('Failed to update repository capacity: The specified bucket does not exist.'),
      ).toBeInTheDocument();
    });
  });
});

describe('VeeamCapacityModal global error toast', () => {
  let showGlobalToast: ReturnType<typeof useToast>['showToast'];

  const GlobalErrorToastWirer = () => {
    showGlobalToast = useToast().showToast;
    return null;
  };

  const BaseWrapper = NewWrapper();
  const WrapperWithGlobalErrorToast = ({ children }: { children: ReactNode }) => (
    <BaseWrapper>
      <GlobalErrorToastWirer />
      {children}
    </BaseWrapper>
  );

  beforeEach(() => {
    jest.clearAllMocks();
    mockUsePutObject.mockImplementation((options?: { meta?: { suppressGlobalError?: boolean } }) => ({
      mutate: jest.fn(),
      mutateAsync: async (_variables: unknown, callbacks?: { onError?: (error: Error) => void }) => {
        const error = Object.assign(new Error('Access Denied'), { $metadata: { httpStatusCode: 403 } });
        if (!options?.meta?.suppressGlobalError) {
          showGlobalToast({ open: true, status: 'error', message: error.message });
        }
        callbacks?.onError?.(error);
        throw error;
      },
      status: 'idle',
      isIdle: true,
      isLoading: false,
      isSuccess: false,
      isError: false,
      data: undefined,
      error: null,
      reset: jest.fn(),
    }));
  });

  it('should display a single error toast when the capacity.xml PUT is rejected with a 403', async () => {
    render(<VeeamCapacityModal bucketName={bucketName} maxCapacity={114748364800} status={'success'} />, {
      wrapper: WrapperWithGlobalErrorToast,
    });

    fireEvent.click(screen.getByLabelText('Edit repository capacity'));
    fireEvent.change(screen.getByRole('spinbutton', { name: /Repository capacity/ }), { target: { value: '200' } });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(screen.getByText('Failed to update repository capacity: Access Denied')).toBeInTheDocument();
    });
    expect(screen.getAllByText(/Access Denied/)).toHaveLength(1);
  });
});
