import { FormSection } from '@scality/core-ui';
import { onlineManager, QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, render, waitFor } from '@testing-library/react';
import { FormProvider, useForm } from 'react-hook-form';
import { ThemeProvider } from 'styled-components';
import { theme } from '../../../../utils/testUtil';
import { BucketChoiceFields, toAccountBuckets } from './BucketChoiceFields';
import type { ConfigureFormValues } from './schema';

let formValues: () => Partial<ConfigureFormValues> = () => ({});

const ChosenSourceBucket = ({ listBuckets }: { listBuckets: () => Promise<string[]> }) => {
  const methods = useForm<ConfigureFormValues>({
    defaultValues: { sourceBucketNameType: 'existing', sourceBucketName: 'finance-src' },
  });
  formValues = methods.getValues;
  const query = useQuery({ queryKey: ['sourceBuckets'], queryFn: listBuckets });
  return (
    <FormProvider {...methods}>
      <FormSection>
        <BucketChoiceFields
          typeField="sourceBucketNameType"
          nameField="sourceBucketName"
          label="Source Bucket"
          buckets={toAccountBuckets(query, query.data ?? [])}
          noBucketReason="No bucket"
        />
      </FormSection>
    </FormProvider>
  );
};

describe('BucketChoiceFields', () => {
  afterEach(() => onlineManager.setOnline(true));

  it('keeps the chosen bucket while the list waits for the network', async () => {
    onlineManager.setOnline(false);
    const listBuckets = jest.fn().mockResolvedValue(['finance-src']);
    // The bucket lists come from TanStack Query v5, the data browser library's own.
    render(
      <ThemeProvider theme={theme}>
        <QueryClientProvider client={new QueryClient()}>
          <ChosenSourceBucket listBuckets={listBuckets} />
        </QueryClientProvider>
      </ThemeProvider>,
    );
    await act(async () => {});

    expect(listBuckets).not.toHaveBeenCalled();
    expect(formValues()).toMatchObject({ sourceBucketNameType: 'existing', sourceBucketName: 'finance-src' });

    act(() => onlineManager.setOnline(true));
    await waitFor(() => expect(listBuckets).toHaveBeenCalled());
    expect(formValues()).toMatchObject({ sourceBucketNameType: 'existing', sourceBucketName: 'finance-src' });
  });
});
