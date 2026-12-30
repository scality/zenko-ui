import { Banner, Icon, Loader as LoaderCoreUI, Stack } from '@scality/core-ui';
import { Button, Input, Select } from '@scality/core-ui/dist/next';
import { type ChangeEvent, type ReactNode, useMemo, useState } from 'react';
import { useMutation } from 'react-query';
import { useNavigate, useParams } from 'react-router';
import styled from 'styled-components';
import type { LocationV1 } from '../../js/managementClient/api';
import { useWaitForRunningConfigurationVersionToBeUpdated } from '../../js/mutations';
import { Form, FormGroup, FormSection } from '../ui-elements/CoreUIForm';
import { useCreateLocationMutation } from './hooks/useCreateLocationMutation';
import type { LocationTypeKey } from '../../types/config';
import { notFalsyTypeGuard } from '../../types/typeGuards';
import { useManagementClient } from '../ManagementProvider';
import { useLocationsAndEndpoints } from '../next-architecture/domain/business/accounts';
import { useLocationsEndpointsAdapter } from '../next-architecture/ui/LocationsEndpointsAdapterProvider';
import { useInstanceId } from '../next-architecture/ui/AuthProvider';
import { useCapabilities } from '../queries/instanceStatusQuery';
import Loader from '../ui-elements/Loader';
import { type GroupedStorageOption, getLocationTypeKey, selectStorageOptionsGrouped } from '../utils/storageOptions';
import { LocationDetails, storageOptions } from './LocationDetails';
import LocationOptions from './LocationOptions';
import locationFormCheck from './locationFormCheck';
import {
  checkIsRingS3Reseller,
  convertToForm,
  convertToLocation,
  isLocationExists,
  newLocationDetails,
  newLocationForm,
} from './utils';

//Temporary hack waiting for the layout
const StyledForm = styled(Form)`
  height: calc(100vh - 48px);
`;

const FooterWarning = styled.div`
  margin-right: 1rem;
`;

// Form constants
export const ACCESS_KEY_PLACEHOLDER = 'AKI5HMPCLRB86WCKTN2C';
export const SECRET_KEY_PLACEHOLDER = 'QFvIo6l76oe9xgCAw1N/zlPFtdTSZXMMUuANeXc6';
/* A string, so FormSection caps the label column in rem: a number is emitted as literal px
   and cannot grow with the text, while the shell's root font size is viewport-dependent
   (14px at 1268, 18.56px at 1920), so a px cap makes every label wrap on a wide screen.
   19rem is the 280px this replaces, taken at the 14.72px root of a 1440px viewport. */
export const LOCATION_EDITOR_FORCED_LABEL_WIDTH = '19rem';

/** Endpoint field tooltip for S3 / Amazon Glacier S3 (path-style access). */
export const S3_ENDPOINT_PATH_STYLE_TOOLTIP =
  'Endpoint to reach the S3 server, including scheme. The buckets will have a path-style access.';

/** Checkbox label for writing objects without source-bucket prefix. */
export const WRITE_OBJECTS_WITHOUT_PREFIX_LABEL = 'Write objects without prefix';

/** Help text for the "write objects without prefix" option. */
export const WRITE_OBJECTS_WITHOUT_PREFIX_HELP =
  'Your objects will be stored in the target bucket without a source-bucket prefix.';

const StyledSelect = styled(Select)`
  .sc-select__option--is-disabled > * {
    font-style: italic !important;
    padding-left: 4px !important;
  }
`;

/**
 * Build the Option children for the location-type Select from grouped
 * storage options. Each group emits a disabled header Option followed by
 * one Option per real entry. The per-option `disabled` flag (driven by
 * capability checks in selectStorageOptions) is forwarded to the rendered
 * Option so capability-disabled types are unselectable in the dropdown.
 */
export const buildLocationTypeOptions = (groups: GroupedStorageOption[]): ReactNode[] =>
  groups.flatMap((group) => [
    <StyledSelect.Option key={`group-${group.label}`} value={`__group_${group.label}__`} disabled={true}>
      {group.label}
    </StyledSelect.Option>,
    ...group.options.map((opt) => (
      <StyledSelect.Option key={opt.value} value={opt.value} disabled={opt.disabled}>
        {opt.label}
      </StyledSelect.Option>
    )),
  ]);

const makeLabel = (locationType: LocationTypeKey) => {
  const details = storageOptions[locationType];
  return details.name;
};

function getDelayMessage(isApplying: boolean, editingExisting: boolean): string {
  if (isApplying && editingExisting) {
    return 'Changes saved. Expect some delay (up to a few minutes)—the changes are being applied to the platform. Keep this page open.';
  }
  if (isApplying) {
    return 'Location saved. Expect some delay (up to a few minutes)—the location is being applied to the platform. Keep this page open.';
  }
  if (editingExisting) {
    return 'Expect some delay (up to a few minutes)—saving the changes takes time. Keep this page open.';
  }
  return 'Expect some delay (up to a few minutes)—creating the location takes time. Keep this page open.';
}

function LocationEditor() {
  const navigate = useNavigate();
  const { locationName } = useParams<{ locationName: string }>();
  const locationsEndpointsAdapter = useLocationsEndpointsAdapter();
  const { locationsAndEndpoints, refetchLocationsEndpointsMutation, status } =
    useLocationsAndEndpoints({
      locationsEndpointsAdapter,
    });
  const locations = locationsAndEndpoints?.locations;
  const locationEditing = locations?.find((location) => location.name === locationName);
  const { capabilities } = useCapabilities();
  const editingExisting = !!(locationEditing && locationEditing.id);
  const [location, setLocation] = useState(convertToForm({ ...newLocationDetails(), ...locationEditing }));
  const selectOptionsGrouped = useMemo(() => {
    return selectStorageOptionsGrouped(capabilities, locations, makeLabel, !editingExisting);
  }, [capabilities, editingExisting, locations]);
  useMemo(() => {
    if (locationEditing) {
      setLocation(convertToForm(locationEditing));
    }
  }, [locationEditing]);

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    const l = { ...location, [e.target.name]: value };
    setLocation(l);
  };

  const managementClient = useManagementClient();
  const instanceId = useInstanceId();
  const createLocationMutation = useCreateLocationMutation();
  const updateLocationMutation = useMutation({
    mutationFn: (location: LocationV1) => {
      return notFalsyTypeGuard(managementClient)
        .updateConfigurationOverlayLocation(location.name, instanceId, location)
        .catch(async (error) => {
          if (error.status === 422) {
            throw await error.json();
          }
          throw error;
        });
    },
  });
  const {
    setReferenceVersion,
    waitForRunningConfigurationVersionToBeUpdated,
    status: waiterStatus,
  } = useWaitForRunningConfigurationVersionToBeUpdated();

  const save = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e) {
      e.preventDefault();
    }

    let submitLocation = { ...location };

    const isRingS3Reseller = checkIsRingS3Reseller(submitLocation.locationType);

    if (isRingS3Reseller) {
      //@ts-expect-error fix this when you are working on it
      submitLocation = {
        ...submitLocation,
        ...{ locationType: 'location-scality-ring-s3-v1' },
      };
    }
    createLocationMutation.reset();
    updateLocationMutation.reset();
    setReferenceVersion({
      onRefTaken: () => {
        if (editingExisting) {
          //@ts-expect-error fix this when you are working on it
          updateLocationMutation.mutate(convertToLocation(submitLocation), {
            onSuccess: () => {
              waitForRunningConfigurationVersionToBeUpdated();
            },
          });
        } else {
          //@ts-expect-error fix this when you are working on it
          createLocationMutation.mutate(convertToLocation(submitLocation), {
            onSuccess: () => {
              waitForRunningConfigurationVersionToBeUpdated();
            },
          });
        }
      },
    });
  };

  useMemo(() => {
    if (waiterStatus === 'success') {
      refetchLocationsEndpointsMutation.mutate(undefined, {
        onSuccess: () => {
          navigate(-1);
        },
      });
    }
  }, [waiterStatus]);

  const loading = createLocationMutation.isLoading || updateLocationMutation.isLoading || waiterStatus === 'waiting';
  const isApplying =
    waiterStatus === 'waiting' && (createLocationMutation.isSuccess || updateLocationMutation.isSuccess);

  const cancel = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e) {
      e.preventDefault();
    }

    navigate(-1);
  };

  const onTypeChange = (locationType: string) => {
    if (location.locationType !== locationType) {
      const l = {
        ...newLocationForm(),
        name: location.name || '',
        locationType,
        details: {},
      };
      //@ts-expect-error fix this when you are working on it
      setLocation(l);
    }
  };

  const onDetailsChange = (details: unknown) => {
    const l = { ...location, details };
    //@ts-expect-error fix this when you are working on it
    setLocation(l);
  };

  const onOptionsChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    const l = {
      ...location,
      options: { ...location.options, [e.target.name]: value },
    };
    setLocation(l);
  };

  const maybeShowDetails = () => {
    if (location.locationType === 'location-file-v1') {
      return null;
    }

    return (
      <LocationDetails
        edit
        locationType={location.locationType}
        details={location.details}
        onChange={onDetailsChange}
        editingExisting={editingExisting}
        //@ts-expect-error fix this when you are working on it
        capabilities={capabilities}
      />
    );
  };

  const { disable, errorMessage: errorMessageFront } = locationFormCheck(location);
  let displayErrorMessage: string | undefined;

  const hasError = createLocationMutation.isError || updateLocationMutation.isError || waiterStatus === 'error';

  const errorMessage =
    //@ts-expect-error fix this when you are working on it
    createLocationMutation.error?.message ||
    //@ts-expect-error fix this when you are working on it
    updateLocationMutation.error?.message ||
    (waiterStatus === 'error' ? 'Error while saving location' : undefined);

  if (errorMessageFront) {
    displayErrorMessage = errorMessageFront;
  } else if (hasError && errorMessage) {
    displayErrorMessage = `Could not save: ${errorMessage}`;
  }

  const delayMessage = getDelayMessage(isApplying, editingExisting);

  const locationTypeKey = getLocationTypeKey(location);

  if (status === 'loading' || status === 'idle') {
    //@ts-expect-error fix this when you are working on it
    return <Loader>Loading location...</Loader>;
  }

  return (
    <StyledForm
      responsive
      layout={{
        kind: 'page',
        title: `${locationEditing ? 'Edit' : 'Add New'} Storage Location`,
      }}
      requireMode="partial"
      banner={
        displayErrorMessage && (
          <Banner icon={<Icon name="Exclamation-circle" />} title="Error" variant="danger">
            {displayErrorMessage}
          </Banner>
        )
      }
      leftActions={
        loading && !displayErrorMessage ? (
          <FooterWarning>
            <Banner variant="warning" icon={<Icon color="statusWarning" name="Exclamation-circle" />}>
              {delayMessage}
            </Banner>
          </FooterWarning>
        ) : undefined
      }
      rightActions={
        <Stack gap="r16">
          <Button type="button" variant="outline" disabled={loading} onClick={cancel} label="Cancel" />

          <Button
            type="button"
            variant="primary"
            icon={loading ? <LoaderCoreUI size="small" /> : locationEditing && <Icon name="Save" />}
            disabled={disable || loading || !isLocationExists(location.locationType)}
            onClick={save}
            label={isApplying ? 'Applying...' : loading ? 'Saving...' : locationEditing ? 'Save Changes' : 'Create'}
          />
        </Stack>
      }
    >
      {locations && locations.length >= 6 && (
        <Banner
          icon={
            <Icon
              color={locations.length >= 10 ? 'statusCritical' : 'statusWarning'}
              name={locations.length >= 10 ? 'Times-circle' : 'Exclamation-circle'}
            />
          }
          variant={locations.length >= 10 ? 'danger' : 'warning'}
        >
          {locations.length >= 10
            ? `This instance has already ${locations.length} storage locations. It is strongly recommended not to exceed 10 per platform.`
            : `${locations.length} of 10 locations have been created on this instance. You are approaching the platform limit.`}
        </Banner>
      )}
      <FormSection title={{ name: 'General' }} forceLabelWidth={LOCATION_EDITOR_FORCED_LABEL_WIDTH}>
        <FormGroup
          id="name"
          content={
            <Input
              id="name"
              type="text"
              name="name"
              onChange={onChange}
              value={location.name}
              placeholder="us-west-2"
              disabled={editingExisting}
              autoComplete="off"
            />
          }
          required
          helpErrorPosition="bottom"
          labelHelpTooltip={
            <>
              Location name that will be used in ARTESCA Data Services. It is not known to the storage provider. <br />{' '}
              <br />
              Use only lowercase letters, numbers, and dashes.
            </>
          }
          label="Location Name"
        />

        <FormGroup
          id="locationType"
          labelHelpTooltip={
            <>
              Each Storage location type has its own requirements.
              <br /> <br />
              Unlike ARTESCA local storage, all public clouds require authentication information.
            </>
          }
          required
          helpErrorPosition="bottom"
          label="Location Type"
          content={
            <StyledSelect
              id="locationType"
              placeholder="Select a location type..."
              onChange={onTypeChange}
              disabled={editingExisting}
              //@ts-expect-error fix this when you are working on it
              value={locationTypeKey}
            >
              {buildLocationTypeOptions(selectOptionsGrouped)}
            </StyledSelect>
          }
        />
      </FormSection>

      {locationTypeKey && (
        <>
          {maybeShowDetails()}
          <LocationOptions
            locationType={location.locationType}
            locationOptions={location.options}
            onChange={onOptionsChange}
          />
        </>
      )}
    </StyledForm>
  );
}

export default LocationEditor;
