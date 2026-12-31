import { FormattedDateTime, Icon, spacing } from '@scality/core-ui';
import { TextBadge } from '@scality/core-ui/dist/components/textbadge/TextBadge.component';
import { Box, Button, CopyButton } from '@scality/core-ui/dist/next';
import { useBasenameRelativeNavigate } from '@scality/module-federation';
import type { User } from 'aws-sdk/clients/iam';
import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from 'react-query';
import type { CellProps, Row } from 'react-table';
import type IAMClient from '../../js/IAMClient';
import type { ApiError } from '../../types/actions';
import { notFalsyTypeGuard } from '../../types/typeGuards';
import { useCurrentAccount, useDataServiceRole } from '../DataServiceRoleProvider';
import { useErrorHandler } from '../ErrorProvider';
import { useIAMClient } from '../IAMProvider';
import {
  getListAttachedUserPoliciesQuery,
  getListUsersQuery,
  getUserAccessKeysQuery,
  getUserListGroupsQuery,
} from '../queries';
import DeleteConfirmation from '../ui-elements/DeleteConfirmation';
import {
  ROW_ACTION_ICON_ONLY_BELOW,
  ROW_ACTIONS_RESERVED_WIDTH,
  TOOLBAR_ACTION_ICON_ONLY_BELOW,
} from '../ui-elements/responsive';
import { errorParser } from '../utils';
import { type AWS_PAGINATED_ENTITIES, useAwsPaginatedEntities } from '../utils/IAMhooks';
import AwsPaginatedResourceTable from './AwsPaginatedResourceTable';

type InternalUser = {
  userName: string;
  createdOn: Date;
  accessKeys: string | null;
  arn: string;
  actions: null;
};

const AsyncRenderAccessKey = ({ userName }: { userName: string }) => {
  const IAMClient = useIAMClient();
  const navigate = useBasenameRelativeNavigate();
  const currentAccount = useCurrentAccount();
  const { data: accessKeysResult, status: userAccessKeyStatus } = useAwsPaginatedEntities(
    getUserAccessKeysQuery(userName, IAMClient),
    (data) => data.AccessKeyMetadata,
  );
  const accessKeys = useMemo(() => {
    if (userAccessKeyStatus === 'success') {
      return notFalsyTypeGuard(accessKeysResult).length;
    }

    return 0;
  }, [userAccessKeyStatus]);
  return userAccessKeyStatus === 'error' ? null : (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
      }}
    >
      {userAccessKeyStatus === 'loading' && (
        <Box
          mr={12}
          style={{
            marginLeft: 'auto',
          }}
        >
          loading...
        </Box>
      )}
      {userAccessKeyStatus === 'success' ? (
        <Box
          mr={12}
          style={{
            marginLeft: 'auto',
          }}
        >
          {accessKeys > 2 ? <TextBadge variant={'statusWarning'} text={accessKeys}></TextBadge> : accessKeys}
        </Box>
      ) : null}
      <Button
        size="inline"
        icon={<Icon name="Eye" color="textSecondary" />}
        variant="secondary"
        onClick={() => navigate(`/accounts/${currentAccount.account.Name}/users/${userName}/access-keys`)}
        type="button"
        tooltip={{ overlay: 'Checking or creating access keys' }}
        disabled={userAccessKeyStatus === 'loading'}
      />
    </div>
  );
};

const renderAccessKeyComponent = ({ row }) => <AsyncRenderAccessKey userName={row.original.userName} />;

const EditButton = ({ userName }: { userName: string }) => {
  const navigate = useBasenameRelativeNavigate();
  const currentAccount = useCurrentAccount();
  return (
    <Button
      size="inline"
      variant="secondary"
      label="Edit"
      icon={<Icon name="Pen" color="textSecondary" />}
      iconOnly={ROW_ACTION_ICON_ONLY_BELOW}
      onClick={() => navigate(`/accounts/${currentAccount.account.Name}/users/${userName}/update-user`)}
    />
  );
};

const AttachButton = ({ userName, accountName }: { userName: string; accountName: string }) => {
  const navigate = useBasenameRelativeNavigate();
  return (
    <Button
      size="inline"
      variant="secondary"
      label="Attach"
      icon={<Icon name="Link" />}
      iconOnly={ROW_ACTION_ICON_ONLY_BELOW}
      type="button"
      onClick={() => navigate(`/accounts/${accountName}/users/${userName}/attachments`)}
      aria-label={`Attach ${userName}`}
    />
  );
};

const ActionButtons = ({ rowValues, accountName }: { rowValues: InternalUser; accountName?: string }) => {
  const { arn, userName } = rowValues;
  return (
    <Box gap={spacing.r12} alignSelf="flex-end" display="flex" alignItems="center">
      <AttachButton userName={userName} accountName={accountName || ''} />
      <EditButton userName={userName} />
      <CopyButton textToCopy={arn} label="ARN" variant="outline" size="inline" iconOnly={ROW_ACTION_ICON_ONLY_BELOW} />
      <DeleteUserAction userName={userName} accountName={accountName} />
    </Box>
  );
};

const DeleteUserAction = ({ userName, accountName }: { userName: string; accountName?: string }) => {
  const IAMClient = useIAMClient();
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const { handleClientError, showModalError } = useErrorHandler();
  const { data: accessKeysResult, status: accessKeyStatus } = useAwsPaginatedEntities(
    getUserAccessKeysQuery(userName, IAMClient),
    (data) => data.AccessKeyMetadata,
  );
  const { data: listGroupsResult, status: listGroupStatus } = useAwsPaginatedEntities(
    getUserListGroupsQuery(userName, IAMClient),
    (result) => result.Groups,
    true,
  );
  const { data: listAttachedUserPoliciesResult, status: listAttachedUserPoliciesStatus } = useAwsPaginatedEntities(
    getListAttachedUserPoliciesQuery(userName, notFalsyTypeGuard(accountName), IAMClient),
    (result) => result?.AttachedPolicies || [],
    true,
  );

  const deleteUserMutation = useMutation({
    mutationFn: (userName: string) => {
      return IAMClient.deleteUser(userName);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: getListUsersQuery(notFalsyTypeGuard(accountName), IAMClient).queryKey,
      }),
    onError: (error) => {
      try {
        handleClientError(error as ApiError);
      } catch (err) {
        showModalError(errorParser(err as ApiError).message);
      }
    },
  });

  return (
    <>
      <DeleteConfirmation
        show={showModal}
        cancel={() => setShowModal(false)}
        approve={() => {
          return deleteUserMutation.mutateAsync(userName);
        }}
        titleText={`Permanently remove the following user ${userName} ?`}
      />

      <Button
        disabled={
          (accessKeysResult && accessKeysResult?.length >= 1) ||
          (listGroupsResult && listGroupsResult.length >= 1) ||
          (listAttachedUserPoliciesResult && listAttachedUserPoliciesResult?.length >= 1) ||
          accessKeyStatus === 'loading' ||
          listGroupStatus === 'loading' ||
          listAttachedUserPoliciesStatus === 'loading'
        }
        icon={<Icon name="Delete" />}
        style={{ height: spacing.r24, marginLeft: '0.6rem' }}
        label=""
        onClick={() => {
          setShowModal(true);
        }}
        variant="danger"
        tooltip={
          accessKeysResult && accessKeysResult?.length >= 1
            ? {
                overlay: `You can't delete the user with access keys`,
                overlayStyle: { width: '10rem' },
              }
            : (listGroupsResult && listGroupsResult.length >= 1) ||
                (listAttachedUserPoliciesResult && listAttachedUserPoliciesResult?.length >= 1)
              ? {
                  overlay: `You can't delete the user with attachments`,
                  overlayStyle: { width: '10rem' },
                }
              : {
                  overlay: 'Delete',
                }
        }
      />
    </>
  );
};

const AccountUserList = ({ accountName }: { accountName?: string }) => {
  const navigate = useBasenameRelativeNavigate();

  const { roleArn } = useDataServiceRole();

  const listUsersQuery = (IAMClient?: IAMClient | null) =>
    getListUsersQuery(notFalsyTypeGuard(accountName), IAMClient, [roleArn]);
  const getEntitiesFromResult = (page) => page.Users;

  const prepareData = (queryResult: AWS_PAGINATED_ENTITIES<User>): InternalUser[] => {
    if (queryResult.firstPageStatus === 'success') {
      const iamUsers =
        queryResult.data?.map((user) => {
          return {
            userName: user.UserName,
            createdOn: user.CreateDate,
            accessKeys: null,
            arn: user.Arn,
            actions: null,
          };
        }) || [];

      return iamUsers;
    }
    return [];
  };

  const filterData = (iamUsers: InternalUser[], search?: string | null) => {
    if (search) {
      return iamUsers.filter((user: InternalUser) => user.userName.toLowerCase().startsWith(search.toLowerCase()));
    }
    return iamUsers;
  };

  const columns = [
    {
      Header: 'User Name',
      accessor: 'userName',
      cellStyle: {
        flex: 3,
        width: 'unset',
        minWidth: '5rem',
      },
    },
    {
      Header: 'Access Keys',
      accessor: 'accessKeys',
      dropAt: 600,
      cellStyle: {
        width: 'unset',
        textAlign: 'right',
        flex: 1,
        minWidth: '6rem',
      },
      Cell: renderAccessKeyComponent,
    },
    {
      Header: 'Created On',
      accessor: 'createdOn',
      dropAt: 760,
      cellStyle: {
        width: 'unset',
        textAlign: 'right',
        flex: 1,
        minWidth: '7rem',
      },
      Cell: ({ value }: { value: Date }) => <FormattedDateTime format="date-time" value={value} />,
      sortType: (row1: Row<InternalUser>, row2: Row<InternalUser>) =>
        row1.original.createdOn.getTime() - row2.original.createdOn.getTime(),
    }, // Table cell for all the actions (Copy ARN, Edit and Delete)
    {
      Header: '',
      accessor: 'actions',
      cellStyle: {
        textAlign: 'right',
        width: 'unset',
        flex: 'none',
        minWidth: ROW_ACTIONS_RESERVED_WIDTH,
        marginRight: spacing.r12,
      },
      disableSortBy: true,
      Cell: (value: CellProps<InternalUser>) => (
        <ActionButtons rowValues={value.row.original} accountName={accountName} />
      ),
    },
  ];
  return (
    <AwsPaginatedResourceTable
      key={`users-${roleArn}-${accountName}`}
      //@ts-expect-error fix this when you are working on it
      columns={columns}
      additionalHeaders={
        <Button
          icon={<Icon name="Create-add" color="textSecondary" />}
          label="Create User"
          variant="primary"
          iconOnly={TOOLBAR_ACTION_ICON_ONLY_BELOW}
          onClick={() => navigate(`/accounts/${accountName}/create-user`)}
          type="submit"
        />
      }
      defaultSortingKey={'userName'}
      //@ts-expect-error fix this when you are working on it
      getItemKey={(index, iamUsers) => {
        return iamUsers[index].Arn;
      }}
      query={{
        getResourceQuery: listUsersQuery,
        getEntitiesFromResult,
        prepareData,
        filterData,
      }}
      labels={{
        singularResourceName: 'user',
        pluralResourceName: 'users',
        loading: 'Loading users...',
        disabledSearchWhileLoading: 'Search is disabled while loading users',
        errorPreviousHeaders:
          'An error occured, users listing may be incomplete. Please retry' +
          ' and if the error persist contact your support.',
      }}
    />
  );
};

export default AccountUserList;
