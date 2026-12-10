import { ConstrainedText, FormattedDateTime, Icon, Modal, spacing, Wrap } from '@scality/core-ui';

import { Button } from '@scality/core-ui/dist/components/buttonv2/Buttonv2.component';
import { Box, CopyButton } from '@scality/core-ui/dist/next';
import { useBasenameRelativeNavigate, useShellHooks } from '@scality/module-federation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import styled from 'styled-components';
import type { Account } from '../../../../types/account';
import { notFalsyTypeGuard } from '../../../../types/typeGuards';
import { useManagementClient } from '../../../ManagementProvider';
import { useLocationsAndEndpoints } from '../../../next-architecture/domain/business/accounts';
import { useInstanceId } from '../../../next-architecture/ui/AuthProvider';
import { useLocationsEndpointsAdapter } from '../../../next-architecture/ui/LocationsEndpointsAdapterProvider';
import { ButtonContainer } from '../../../ui-elements/Container';
import DeleteConfirmation from '../../../ui-elements/DeleteConfirmation';
import { PANEL_ACTION_ICON_ONLY_BELOW } from '../../../ui-elements/responsive';
import Table, * as T from '../../../ui-elements/TableKeyValue';
import { useAuthGroups, useRolePathName } from '../../../utils/hooks';
import { removeRoleArnStored } from '../../../utils/localStorage';

const TableContainer = styled.div`
  display: flex;
  flex-direction: column;
  padding: ${spacing.r16};
`;
type Props = {
  account: Account;
};

function DeleteAccountButtonAndModal({ account }: Props) {
  const [isModalOpened, setIsModalOpened] = useState(false);
  const navigate = useBasenameRelativeNavigate();
  const queryClient = useQueryClient();
  const rolePathName = useRolePathName();

  const locationsEndpointsAdapter = useLocationsEndpointsAdapter();
  const { refetchLocationsEndpointsMutation } = useLocationsAndEndpoints({
    locationsEndpointsAdapter,
  });
  const instanceId = useInstanceId();
  const managementClient = useManagementClient();
  const { useAuth } = useShellHooks();
  const { getToken } = useAuth();

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const client = notFalsyTypeGuard(managementClient);
      client.setToken(await getToken());
      return client
        .deleteConfigurationOverlayUser(instanceId, undefined, account.Name, rolePathName)
        .catch(async (error: Response) => {
          if (error.status >= 400 && error.status < 500) {
            if (error.status === 409) {
              throw {
                message: 'Unable to delete the account due to the presence of associated resources.',
              };
            }
            throw await error.json();
          }
        });
    },
    onError: () => {
      setIsModalOpened(false);
    },
    onSuccess: () => {
      refetchLocationsEndpointsMutation.mutate(undefined, {
        onSuccess: async () => {
          removeRoleArnStored();
          await queryClient.refetchQueries({ queryKey: ['WebIdentityRoles'] });
          navigate('/accounts');
          setIsModalOpened(false);
        },
      });
    },
  });

  return (
    <>
      {deleteMutation.isError && (
        <Modal
          title="Error"
          isOpen={true}
          close={() => {
            deleteMutation.reset();
          }}
          footer={
            <Wrap>
              <p></p>
              <Button
                variant="primary"
                onClick={() => {
                  deleteMutation.mutate();
                }}
                label="Retry"
              />
            </Wrap>
          }
        >
          {
            //@ts-expect-error fix this when you are working on it
            deleteMutation.error?.message || 'Deletion of the account failed, please retry.'
          }
        </Modal>
      )}
      <DeleteConfirmation
        show={isModalOpened}
        cancel={() => setIsModalOpened(false)}
        approve={() => deleteMutation.mutate()}
        isLoading={deleteMutation.isPending || refetchLocationsEndpointsMutation.isPending}
        titleText={`Are you sure you want to delete account: ${account.Name} ?`}
      />
      <Button
        id="delete-account-btn"
        icon={<Icon name="Delete" />}
        onClick={() => setIsModalOpened(true)}
        variant="danger"
        label="Delete Account"
        iconOnly={PANEL_ACTION_ICON_ONLY_BELOW}
      />
    </>
  );
}

function AccountInfo({ account }: Props) {
  const { isStorageManager } = useAuthGroups();

  // TODO: Should we let the user delete accounts that still owns buckets.
  return (
    <TableContainer>
      <Box container>
        <Wrap alignItems="center" marginBottom={spacing.r16}>
          <h3>Account details</h3>
          {isStorageManager && (
            <ButtonContainer>
              <DeleteAccountButtonAndModal account={account} />
            </ButtonContainer>
          )}
        </Wrap>
      </Box>
      <Table id="account-details-table">
        <T.Body>
          <T.Row>
            <T.Key> Account ID </T.Key>
            <T.Value>
              <ConstrainedText text={account.id} lineClamp={2} />
            </T.Value>
            <T.ExtraCell>
              {' '}
              <CopyButton textToCopy={account.id} />{' '}
            </T.ExtraCell>
          </T.Row>
          <T.Row>
            <T.Key> Name </T.Key>
            <T.Value>
              <ConstrainedText text={account.Name} lineClamp={2} />
            </T.Value>
            <T.ExtraCell>
              {' '}
              <CopyButton textToCopy={account.Name} />{' '}
            </T.ExtraCell>
          </T.Row>
          <T.Row>
            <T.Key> Creation Date </T.Key>
            <T.Value>
              <FormattedDateTime format="date-time" value={new Date(account.CreationDate)} />
            </T.Value>
          </T.Row>
          {/* We have to hide this two fields until the information is ready from GetRolesForWebIdentity() */}
          {/* <T.Row>
            <T.Key> Root User Email </T.Key>
            <T.Value> {account.email} </T.Value>
            <T.ExtraCell>
              {' '}
              <Clipboard text={account.email} />{' '}
            </T.ExtraCell>
          </T.Row>
          <T.Row>
            <T.Key> Root User ARN </T.Key>
            <T.Value> {account.arn} </T.Value>
            <T.ExtraCell>
              {' '}
              <Clipboard text={account.arn} />{' '}
            </T.ExtraCell>
          </T.Row> */}
        </T.Body>
      </Table>
    </TableContainer>
  );
}

export default AccountInfo;
