import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { IAM } from 'aws-sdk';
import { useDataServiceRole } from '../../../DataServiceRoleProvider';
import { useIAMClient } from '../../../IAMProvider';

export const ACCESS_KEYS_QUERY_KEY = 'accountAccessKeys';

export type AccessKeyMetadata = IAM.AccessKeyMetadata;

export const useAccessKeysQuery = () => {
  const iamClient = useIAMClient();
  const { roleArn } = useDataServiceRole();

  return useQuery<AccessKeyMetadata[], Error>({
    queryKey: [ACCESS_KEYS_QUERY_KEY, roleArn],
    queryFn: async () => {
      const resp = await iamClient.listOwnAccessKeys();
      return resp.AccessKeyMetadata || [];
    },
    enabled: !!roleArn && !!iamClient.client,
  });
};

export const useDeleteAccessKeyMutation = () => {
  const iamClient = useIAMClient();
  const { roleArn } = useDataServiceRole();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (accessKeyId: string) => {
      //@ts-expect-error fix this when you are working on it - root user delete
      return iamClient.deleteAccessKey(accessKeyId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [ACCESS_KEYS_QUERY_KEY, roleArn] });
    },
  });
};
