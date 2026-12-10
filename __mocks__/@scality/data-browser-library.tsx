import { Loader } from '@scality/core-ui';
import React from 'react';

/**
 * Mock for @scality/data-browser-library
 *
 * This mock is necessary because:
 * 1. The library uses ESM modules which Jest 27 has limited support for
 * 2. Following unit testing best practices: mock external dependencies to isolate tests
 */

export class EnhancedS3Error extends Error {
  constructor(message: string, name: string) {
    super(message);
    this.name = name;
  }
}

export const isEnhancedS3Error = (error: unknown): error is EnhancedS3Error => error instanceof EnhancedS3Error;

export const DataBrowserProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  return <>{children}</>;
};

export const useCreateBucket = jest.fn(() => ({
  mutate: jest.fn(),
  mutateAsync: jest.fn(),
  status: 'idle',
  isIdle: true,
  isLoading: false,
  isSuccess: false,
  isError: false,
  data: undefined,
  error: null,
  reset: jest.fn(),
}));

export const useSetBucketVersioning = jest.fn(() => ({
  mutate: jest.fn(),
  mutateAsync: jest.fn(),
  status: 'idle',
  isIdle: true,
  isLoading: false,
  isSuccess: false,
  isError: false,
  data: undefined,
  error: null,
  reset: jest.fn(),
}));

export const useGetBucketVersioning = jest.fn(() => ({
  data: undefined,
  status: 'idle',
  isLoading: false,
  isError: false,
  error: null,
  refetch: jest.fn().mockResolvedValue({ data: { Status: undefined } }),
}));

export const useGetBucketObjectLockConfiguration = jest.fn(() => ({
  data: undefined,
  error: null,
  isLoading: false,
  isError: false,
  status: 'pending',
}));

export const useGetBucketReplication = jest.fn(() => ({
  data: undefined,
  status: 'idle',
  isLoading: false,
  isError: false,
  error: null,
  refetch: jest.fn().mockResolvedValue({ data: { ReplicationConfiguration: { Role: '', Rules: [] } } }),
}));

export const useSetBucketReplication = jest.fn(() => ({
  mutate: jest.fn(),
  mutateAsync: jest.fn(),
  status: 'idle',
  isIdle: true,
  isLoading: false,
  isSuccess: false,
  isError: false,
  data: undefined,
  error: null,
  reset: jest.fn(),
}));

export const useSetBucketTagging = jest.fn(() => ({
  mutate: jest.fn(),
  mutateAsync: jest.fn(),
  status: 'idle',
  isIdle: true,
  isLoading: false,
  isSuccess: false,
  isError: false,
  data: undefined,
  error: null,
  reset: jest.fn(),
}));

export const usePutObject = jest.fn(() => ({
  mutate: jest.fn(),
  mutateAsync: jest.fn(),
  status: 'idle',
  isIdle: true,
  isLoading: false,
  isSuccess: false,
  isError: false,
  data: undefined,
  error: null,
  reset: jest.fn(),
}));

export const useGetBucketTagging = jest.fn(() => ({
  data: { TagSet: [] },
  status: 'success',
  isLoading: false,
  isSuccess: true,
  isError: false,
  error: null,
  refetch: jest.fn(),
}));

export const useGetBucketLocation = jest.fn(() => ({
  data: undefined,
  status: 'pending',
  isLoading: true,
  isSuccess: false,
  isError: false,
  error: null,
  refetch: jest.fn(),
}));

export const useGetObject = jest.fn(() => ({
  data: undefined,
  status: 'idle',
  isLoading: false,
  isSuccess: false,
  isError: false,
  error: null,
  refetch: jest.fn(),
}));

export const DataBrowserUI = () => null;

export const useBuckets = jest.fn(() => ({
  data: undefined,
  status: 'idle',
  isLoading: false,
  isSuccess: false,
  isError: false,
  error: null,
}));

export const useIsBucketEmpty = jest.fn(() => ({
  isEmpty: null,
  isLoading: false,
  error: null,
}));

export const BucketOverviewField = ({
  label,
  value,
  loading,
  error,
  errorMessage = 'Error',
  children,
  actions,
}: {
  label: string;
  value?: React.ReactNode;
  loading?: boolean;
  error?: boolean;
  errorMessage?: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
}) => {
  const renderValue = () => {
    if (loading) return <Loader />;
    if (error) return errorMessage;
    return children || value || 'N/A';
  };

  return (
    <div>
      <span>{label}</span>
      <span>{renderValue()}</span>
      {actions}
    </div>
  );
};
