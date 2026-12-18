import { InfoMessage, spacing, Text } from '@scality/core-ui';
import {
  DataBrowserProvider,
  useBuckets,
  useGetBucketObjectLockConfiguration,
  useIsBucketEmpty,
} from '@scality/data-browser-library';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useFormContext } from 'react-hook-form';
import { useTheme } from 'styled-components';
import { useAssumeRoleQuery, useS3ConfigFromAssumeRoleResult } from '../../../../DataServiceRoleProvider';
import { useListAccounts } from '../../../../next-architecture/domain/business/accounts';
import { useAccessibleAccountsAdapter } from '../../../../next-architecture/ui/AccessibleAccountsAdapterProvider';
import { useSettledError } from '../../../../utils/queryStatus';
import { toSourceObjectLockEnabled } from '../../hooks/sourceObjectLock';
import { BucketChoiceFields, toAccountBuckets } from './BucketChoiceFields';
import type { ConfigureFormValues } from './schema';

const SOURCE_BUCKET = {
  typeField: 'sourceBucketNameType',
  nameField: 'sourceBucketName',
  label: 'Source Bucket',
  noBucketReason: 'This account has no bucket on the source',
} as const;

const OBJECT_LOCK_READ_ERROR =
  "Could not read the source bucket's Object Lock configuration. Check access to this bucket, or choose another one.";

const ListedSourceBuckets = ({ roleArn }: { roleArn: string }) => {
  const { data, isPending, isError } = useBuckets(undefined, { retry: false });
  // Stable across renders: the form resets a picked bucket whenever this list changes.
  const buckets = useMemo(
    () =>
      toAccountBuckets(
        { isPending, isError },
        (data?.Buckets ?? []).flatMap((bucket) => bucket.Name ?? []),
      ),
    [data, isPending, isError],
  );

  const { watch, setValue } = useFormContext<ConfigureFormValues>();
  // An empty name leaves the check idle; a bucket about to be created cannot hold anything.
  const reusedBucketName = watch('sourceBucketNameType') === 'existing' ? (watch('sourceBucketName') ?? '') : '';
  const { isEmpty } = useIsBucketEmpty(reusedBucketName);
  const objectLock = useGetBucketObjectLockConfiguration(
    { Bucket: reusedBucketName },
    { enabled: reusedBucketName !== '', retry: false },
  );
  // The same bucket name can exist in two accounts.
  const objectLockError = useSettledError(objectLock, `${roleArn} ${reusedBucketName}`);
  const sourceObjectLockEnabled =
    reusedBucketName === '' ? false : toSourceObjectLockEnabled({ ...objectLock, error: objectLockError });
  const objectLockReadFailed = reusedBucketName !== '' && sourceObjectLockEnabled === null && !!objectLockError;
  useEffect(() => {
    setValue('sourceObjectLockEnabled', sourceObjectLockEnabled);
  }, [sourceObjectLockEnabled, setValue]);

  return (
    <>
      <BucketChoiceFields {...SOURCE_BUCKET} buckets={buckets} />
      {objectLockReadFailed && (
        <div style={{ marginBottom: spacing.r24 }}>
          <Text color="statusCritical">{OBJECT_LOCK_READ_ERROR}</Text>
        </div>
      )}
      {isEmpty === false && (
        <div style={{ marginBottom: spacing.r24 }}>
          <InfoMessage
            title="Existing objects are not replicated"
            content="Only objects written after the rule is created are copied to the destination."
          />
        </div>
      )}
    </>
  );
};

export const SourceBucketChoiceFields = ({ accountName }: { accountName: string | null }) => {
  const theme = useTheme();
  const queryClient = useQueryClient();
  const { getQuery } = useAssumeRoleQuery();
  const { getS3Config } = useS3ConfigFromAssumeRoleResult();
  const accessibleAccountsAdapter = useAccessibleAccountsAdapter();
  const { setValue } = useFormContext<ConfigureFormValues>();
  const { accounts } = useListAccounts({ accessibleAccountsAdapter });
  const roleArn =
    accounts.status === 'success'
      ? accounts.value.find((account) => account.name === accountName)?.preferredAssumableRoleArn
      : undefined;

  useEffect(() => {
    if (!roleArn) setValue('sourceObjectLockEnabled', false);
  }, [roleArn, setValue]);

  if (!roleArn) return <BucketChoiceFields {...SOURCE_BUCKET} buckets={null} />;

  // As the ISV assistant lists an account's IAM users: its role is assumed for the call,
  // the app-wide role stays the one the rest of the UI works as.
  const getSourceS3Config = () => ({
    ...getS3Config(undefined, roleArn),
    credentials: async () => {
      const { Credentials } = await getQuery(roleArn).queryFn();
      return {
        accessKeyId: Credentials.AccessKeyId,
        secretAccessKey: Credentials.SecretAccessKey,
        sessionToken: Credentials.SessionToken,
        expiration: Credentials.Expiration,
      };
    },
  });

  return (
    <DataBrowserProvider getS3Config={getSourceS3Config} theme={theme} enableDevtools={false} queryClient={queryClient}>
      <ListedSourceBuckets roleArn={roleArn} />
    </DataBrowserProvider>
  );
};
