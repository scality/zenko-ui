import { Banner, EmptyState, Icon, IconHelp, Loader, Stack, spacing, Wrap } from '@scality/core-ui';
import { Box, Button, Table } from '@scality/core-ui/dist/next';
import { useBasenameRelativeNavigate, useShellHooks } from '@scality/module-federation';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from 'react-query';
import type { CellProps, CoreUIColumn } from 'react-table';
import styled from 'styled-components';
import { useWaitForRunningConfigurationVersionToBeUpdated } from '../../js/mutations';
import { notFalsyTypeGuard } from '../../types/typeGuards';
import { useManagementClient } from '../ManagementProvider';
import { queries, useLocationsAndEndpoints } from '../next-architecture/domain/business/accounts';
import { useListLocations } from '../next-architecture/domain/business/locations';
import type { Location } from '../next-architecture/domain/entities/location';
import { useLocationsEndpointsAdapter } from '../next-architecture/ui/LocationsEndpointsAdapterProvider';
import { useInstanceId } from '../next-architecture/ui/AuthProvider';
import { useConfig } from '../next-architecture/ui/ConfigProvider';
import { useMetricsAdapter } from '../next-architecture/ui/MetricsAdapterProvider';
import { getDataUsedColumn } from '../next-architecture/ui/metrics/DataUsedColumn';
import { useBucketList } from '../queries/instanceStatusQuery';
import { ColdStorageIcon } from '../ui-elements/ColdStorageIcon';
import DeleteConfirmation from '../ui-elements/DeleteConfirmation';
import { HelpLocationTargetBucket } from '../ui-elements/Help';
import { TOOLBAR_ACTION_ICON_ONLY_BELOW } from '../ui-elements/responsive';
import { TableHeaderWrapper } from '../ui-elements/Table';
import { useAuthGroups } from '../utils/hooks';
import { getLocationType } from '../utils/storageOptions';
import { StartCRRConfigurationButton } from './CRRSetupWizard/StartCRRConfigurationButton';
import { PauseAndResume } from './PauseAndResume';
import { getLocationDeletionBlocker } from './utils';
import { isAwaitingData } from '../utils/queryStatus';

const TooltipList = styled.ul`
  margin-left: ${spacing.r8};
  li {
    margin-bottom: 0;
  }
`;

/**
 * Action buttons for location row.
 */
const ActionButtons = ({ rowValues }: { rowValues: Location }) => {
  const { name: locationName } = rowValues;
  const navigate = useBasenameRelativeNavigate();
  const { bucketList: buckets, status: bucketListStatus } = useBucketList();
  const [showModal, setShowModal] = useState(false);
  const locationsEndpointsAdapter = useLocationsEndpointsAdapter();
  const { locationsAndEndpoints, refetchLocationsEndpointsMutation } = useLocationsAndEndpoints(
    { locationsEndpointsAdapter },
  );

  const managementClient = useManagementClient();
  const instanceId = useInstanceId();
  const { useAuth } = useShellHooks();
  const { getToken } = useAuth();
  const deleteMutation = useMutation({
    mutationFn: async (locationName: string) => {
      const client = notFalsyTypeGuard(managementClient);
      client.setToken(await getToken());
      return client.deleteConfigurationOverlayLocation(locationName, instanceId);
    },
  });
  const {
    setReferenceVersion,
    status: waiterStatus,
    waitForRunningConfigurationVersionToBeUpdated,
  } = useWaitForRunningConfigurationVersionToBeUpdated();
  const queryClient = useQueryClient();
  const handleDeleteClick = (locationName: string) =>
    new Promise<void>((resolve, reject) => {
      setReferenceVersion({
        onRefError: reject,
        onRefTaken: () => {
          deleteMutation
            .mutateAsync(locationName, {
              onSuccess: () => {
                const newLocationsEndpoints = {
                  ...locationsAndEndpoints,
                  locations: locationsAndEndpoints?.locations.filter((location) => location.name !== locationName),
                };

                queryClient.setQueryData(
                  queries.listLocationsAndEndpoints(locationsEndpointsAdapter).queryKey,
                  newLocationsEndpoints,
                );
                waitForRunningConfigurationVersionToBeUpdated();
              },
            })
            .then(() => resolve(), reject);
        },
      });
    });

  useEffect(() => {
    if (waiterStatus === 'success') {
      refetchLocationsEndpointsMutation.mutate();
    }
  }, [waiterStatus]);

  const { isBuiltin, hasBucket, hasEndpoint } = getLocationDeletionBlocker(
    rowValues,
    buckets,
    locationsAndEndpoints?.endpoints || [],
  );
  // Disable deletion while bucket list is still loading to prevent incorrect state
  const isDataLoading = isAwaitingData(bucketListStatus);
  const isDeletionDisabled = isBuiltin || hasBucket || hasEndpoint || isDataLoading;

  const TooltipOverlay = () => {
    return isDeletionDisabled ? (
      isBuiltin ? (
        <>You cannot delete a default location</>
      ) : (
        <div>
          You cannot delete this location because it has:
          <TooltipList>
            {hasBucket && <li>at least one bucket</li>}
            {hasEndpoint && <li>at least one data service</li>}
          </TooltipList>
        </div>
      )
    ) : (
      <>Delete location</>
    );
  };
  const deleteLocationButtonAriaLabel = isDeletionDisabled
    ? 'Delete Location is disabled for this location'
    : 'Delete Location';

  const isEditButtonDisabled = rowValues.isBuiltin || rowValues.type === 'location-scality-hdclient-v2';

  return (
    <div>
      <DeleteConfirmation
        show={showModal}
        isLoading={deleteMutation.isLoading || waiterStatus === 'waiting'}
        cancel={() => setShowModal(false)}
        approve={() => handleDeleteClick(locationName)}
        titleText={
          <>
            Permanently remove the following location {locationName}?
            <Box marginTop={spacing.r16}>
              <Banner variant="warning" icon={<Icon name="Exclamation-circle" color="statusWarning" />}>
                Please ensure this location is not used by any replication or lifecycle rules before deleting.
              </Banner>
            </Box>
          </>
        }
      />
      <Wrap>
        <div></div>
        <Stack gap={'r8'}>
          <Button
            icon={<Icon name="Edit" />}
            variant="secondary"
            size="inline"
            onClick={() => navigate(`/locations/${locationName}/edit`)}
            type="button"
            aria-label="Edit Location"
            tooltip={
              isEditButtonDisabled
                ? {
                    overlay: 'Edit Location is disabled for this location',
                    placement: 'top',
                  }
                : {
                    overlay: 'Edit Location',
                    placement: 'top',
                  }
            }
            disabled={isEditButtonDisabled}
          />
          <Button
            size="inline"
            icon={<Icon name="Delete" />}
            variant="danger"
            onClick={() => setShowModal(true)}
            type="button"
            tooltip={{
              overlay: <TooltipOverlay />,
              overlayStyle: { textAlign: 'left' },
            }}
            aria-label={deleteLocationButtonAriaLabel}
            disabled={isDeletionDisabled}
          />
        </Stack>
      </Wrap>
    </div>
  );
};

export function LocationsList() {
  const navigate = useBasenameRelativeNavigate();
  const { isStorageManager, isStorageUsageReporter } = useAuthGroups();
  const locationsEndpointsAdapter = useLocationsEndpointsAdapter();
  const metricsAdapter = useMetricsAdapter();
  const { locations } = useListLocations({
    locationsEndpointsAdapter,
    metricsAdapter,
  });
  const { locationsAndEndpoints } = useLocationsAndEndpoints({
    locationsEndpointsAdapter,
  });

  const data = useMemo(() => {
    if (locations.status === 'success') return Object.values(locations.value);
    else return [];
  }, [locations]);

  const { basePath } = useConfig();

  const SEARCH_QUERY_PARAM = 'search';
  const columns = useMemo(() => {
    const dataUsedColumn = getDataUsedColumn(
      (location: Location) => {
        return location;
      },
      // Without the StorageManager columns after it, Data Used is the last column and needs the right gutter.
      { flex: '0.4', ...(isStorageManager ? {} : { paddingRight: spacing.r16 }) },
    );
    const dataUsedColumnDroppable = { ...dataUsedColumn, dropAt: 780 };

    const columns: CoreUIColumn<Location>[] = [
      {
        Header: 'Location Name',
        accessor: 'name',
        cellStyle: {
          textAlign: 'left',
          minWidth: '10rem',
          flex: 1,
          width: 'unset',
        },
      },
      {
        Header: 'Location Type',
        accessor: 'type',
        cellStyle: {
          textAlign: 'left',
          minWidth: '10rem',
          flex: 1,
          width: 'unset',
        },
        Cell(value: CellProps<Location>) {
          const rowValues = value.row.original;
          const locationType = getLocationType(rowValues);
          if (rowValues.isCold) {
            return (
              <Stack>
                <ColdStorageIcon /> {locationType}
              </Stack>
            );
          }
          return locationType;
        },
      },
      {
        Header: (
          <>
            Target Bucket <HelpLocationTargetBucket />
          </>
        ),
        //@ts-expect-error fix this when you are working on it
        accessor: 'details.bucketName',
        dropAt: 900,
        cellStyle: {
          textAlign: 'left',
          minWidth: '9rem',
          flex: '0.3',
          width: 'unset',
        },
      },
      ...(isStorageManager || isStorageUsageReporter ? [dataUsedColumnDroppable] : []),
    ];

    if (!isStorageManager) {
      return columns;
    }

    columns.push({
      Header: (
        <>
          Replication status{' '}
          <IconHelp
            placement="top"
            overlayStyle={{ width: '24rem' }}
            tooltipMessage={
              <>
                Pausing the replication will halt asynchronous metadata updates and replication targeting this location.
                <br /> <br />
                Any new object added to the source location will be queued and processed only once the replication is
                resumed.
              </>
            }
          />
        </>
      ),
      accessor: 'id',
      disableSortBy: true,
      dropAt: 660,
      cellStyle: {
        textAlign: 'left',
        minWidth: '9.5rem',
        flex: '0.5',
        width: 'unset',
      },
      Cell: ({ row: { original } }) => <PauseAndResume locationName={original.name} />,
    });

    columns.push({
      Header: '',
      accessor: 'details',
      cellStyle: {
        textAlign: 'right',
        /* 5rem holds the two icon-only buttons and the gap between them. */
        minWidth: '5rem',
        marginLeft: 'auto',
        flex: '0.2',
        paddingRight: '18px',
        width: 'unset',
      },
      disableSortBy: true,
      Cell: (value: CellProps<Location>) => {
        return <ActionButtons rowValues={value.row.original} />;
      },
    });
    return columns;
  }, [locations, isStorageManager, isStorageUsageReporter]);

  if (locations.status === 'loading' || locations.status === 'unknown') {
    return (
      <Loader centered size="massive">
        <>Loading Locations...</>
      </Loader>
    );
  }

  if (data.length === 0) {
    return (
      <EmptyState
        icon="Map-marker"
        link={isStorageManager ? `${basePath}/create-location` : undefined}
        listedResource={{ singular: 'location', plural: 'locations' }}
      />
    );
  }

  return (
    <Box container display="flex" flexDirection="column" flex="1" id="location-list">
      <Table
        columns={columns}
        status={locations.status}
        data={data}
        defaultSortingKey={'name'}
        revealDroppedColumns
        entityName={{
          en: {
            singular: 'location',
            plural: 'locations',
          },
        }}
      >
        <TableHeaderWrapper
          search={<Table.SearchWithQueryParams queryParams={SEARCH_QUERY_PARAM} />}
          actions={
            isStorageManager && (
              <Stack gap="r16">
                <StartCRRConfigurationButton />
                <Button
                  icon={<Icon name="Create-add" />}
                  label="Create Location"
                  variant="primary"
                  iconOnly={TOOLBAR_ACTION_ICON_ONLY_BELOW}
                  onClick={() => navigate('/create-location')}
                  type="submit"
                />
              </Stack>
            )
          }
        />

        <Table.SingleSelectableContent
          id="singleTable"
          rowHeight="h40"
          separationLineVariant="backgroundLevel1"
          //@ts-expect-error fix this when you are working on it
          customItemKey={(index: number, data: Array<Location>) => data[index].name}
          //@ts-expect-error fix this when you are working on it
          key={(index: number, data: Array<Location>) => data[index].name}
        >
          {(Rows) => <>{Rows}</>}
        </Table.SingleSelectableContent>
      </Table>
    </Box>
  );
}
