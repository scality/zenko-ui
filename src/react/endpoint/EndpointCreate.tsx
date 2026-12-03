import { joiResolver } from '@hookform/resolvers/joi';
import { Banner, Form, FormGroup, FormSection, Icon, Stack, spacing } from '@scality/core-ui';
import { Box, Button, Input, Select } from '@scality/core-ui/dist/next';
import { useBasenameRelativeNavigate } from '@scality/module-federation';
import Joi from 'joi';
import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import styled from 'styled-components';
import { useCreateEndpointMutation, useWaitForRunningConfigurationVersionToBeUpdated } from '../../js/mutations';
import { renderLocation } from '../locations/utils';
import { useLocationsAndEndpoints } from '../next-architecture/domain/business/accounts';
import { useLocationsEndpointsAdapter } from '../next-architecture/ui/LocationsEndpointsAdapterProvider';
import { TOOLTIP_ARTESCA_PLUS_VEEAM_DEFAULT_MODE } from '../next-architecture/ui/ArtescaLibraryProvider';
import { useInstanceId } from '../next-architecture/ui/AuthProvider';
import { useArtescaPlusVeeamMode } from './hooks';

const BannerMessageList = styled.ul`
  margin: ${spacing.r8} 0;
  padding-left: ${spacing.r16};
  li {
    margin-bottom: ${spacing.r8};
  }
`;

// Lowercase DNS name (RFC 1123 labels), as accepted by both the management API and
// the zenko-operator. A hostname the operator rejects stalls the whole Data Services
// deployment and gets no certificate.
const HOSTNAME_PATTERN = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$/;

const schema = Joi.object({
  hostname: Joi.string().label('Hostname').required().min(3).max(253).pattern(HOSTNAME_PATTERN).messages({
    'string.pattern.base':
      '"Hostname" must be a valid DNS name: lowercase letters, digits, "-" and "." only, starting and ending with a letter or digit',
  }),
  locationName: Joi.string().required(),
});

function EndpointCreate() {
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isValid },
  } = useForm({
    mode: 'onChange',
    resolver: joiResolver(schema),
    defaultValues: {
      hostname: '',
      locationName: 'us-east-1',
    },
  });
  const navigate = useBasenameRelativeNavigate();
  const locationsEndpointsAdapter = useLocationsEndpointsAdapter();
  const { locationsAndEndpoints, status, refetchLocationsEndpointsMutation } =
    useLocationsAndEndpoints({
      locationsEndpointsAdapter,
    });
  const createEndpointMutation = useCreateEndpointMutation();
  const instanceId = useInstanceId();
  const loading = status === 'idle' || status === 'loading';
  const {
    setReferenceVersion,
    waitForRunningConfigurationVersionToBeUpdated,
    status: waiterStatus,
  } = useWaitForRunningConfigurationVersionToBeUpdated();

  const { artescaPlusVeeamDefaultOrOpenMode, artescaPlusVeeamDefaultOrOpenModeStatus } = useArtescaPlusVeeamMode();

  // Hostnames are case-insensitive (RFC 4343) and S3 endpoints must be lowercase:
  // convert as the user types so the field always shows the value that is saved.
  const hostnameField = register('hostname');
  const onHostnameChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { selectionStart, selectionEnd, value } = event.target;
    const lowercased = value.toLowerCase();
    if (lowercased !== value) {
      event.target.value = lowercased;
      event.target.setSelectionRange(selectionStart, selectionEnd);
    }
    return hostnameField.onChange(event);
  };

  const onSubmit = ({ hostname, locationName }: { hostname: string; locationName: string }) => {
    setReferenceVersion({
      onRefTaken: () => {
        createEndpointMutation.mutate(
          {
            hostname: hostname.toLowerCase(),
            locationName,
            instanceId,
          },
          {
            onSuccess: () => {
              waitForRunningConfigurationVersionToBeUpdated();
            },
          },
        );
      },
    });
  };

  useMemo(() => {
    if (waiterStatus === 'success') {
      refetchLocationsEndpointsMutation.mutate(undefined, {
        onSuccess: () => {
          navigate('/dataservices');
        },
      });
    }
  }, [waiterStatus]);

  const handleCancel = () => {
    navigate('/dataservices');
  };

  return (
    <Form
      layout={{ kind: 'page', title: 'Create new Data Service' }}
      requireMode="partial"
      rightActions={
        <Stack gap="r16">
          <Button
            disabled={createEndpointMutation.isLoading || waiterStatus === 'waiting'}
            id="cancel-btn"
            variant="outline"
            onClick={handleCancel}
            label="Cancel"
            type="button"
          />
          <Button
            disabled={!isValid || artescaPlusVeeamDefaultOrOpenMode === 'default'}
            isLoading={
              createEndpointMutation.isLoading ||
              waiterStatus === 'waiting' ||
              artescaPlusVeeamDefaultOrOpenModeStatus === 'loading' ||
              loading
            }
            tooltip={{
              overlay:
                artescaPlusVeeamDefaultOrOpenMode === 'default' ? TOOLTIP_ARTESCA_PLUS_VEEAM_DEFAULT_MODE : undefined,
            }}
            id="create-endpoint-btn"
            variant="primary"
            onClick={handleSubmit(onSubmit)}
            label={createEndpointMutation.isLoading || waiterStatus === 'waiting' ? 'Creating...' : 'Create'}
          />
        </Stack>
      }
      banner={
        <Stack gap="r16" direction="vertical">
          <Banner
            icon={
              <Box display="flex" alignItems="center" ml={spacing.r8}>
                <Icon name="Exclamation-circle" color="statusWarning" size="lg" />
              </Box>
            }
            variant="warning"
          >
            <BannerMessageList>
              <li>Expect some delay—creating a new Data Service takes time.</li>
              <li>
                Creating a new Data Service will regenerate all Certificates related to Data Services. If these
                Certificates were already replaced by ones issued by your Authority, they will have to be replaced
                again. Contact your Platform admin if needed.
              </li>
            </BannerMessageList>
          </Banner>
          {createEndpointMutation.isError ? (
            <Banner icon={<Icon name="Exclamation-circle" />} title="Error" variant="danger">
              {createEndpointMutation.error?.message}
            </Banner>
          ) : null}
        </Stack>
      }
    >
      <FormSection>
        <FormGroup
          id="hostname"
          label="Hostname (endpoint)"
          labelHelpTooltip="Cannot be modified after creation."
          direction="vertical"
          help="Must be lowercase. Uppercase letters are converted as you type."
          helpErrorPosition="bottom"
          error={errors.hostname?.message ?? ''}
          required
          content={
            <Input
              type="text"
              id="hostname"
              {...hostnameField}
              onChange={onHostnameChange}
              placeholder="s3.example.com"
              autoFocus
              autoComplete="off"
            />
          }
        />
        <FormGroup
          id="locationName"
          label="Storage Location"
          direction="vertical"
          labelHelpTooltip="Cannot be modified after creation."
          required
          content={
            loading ? (
              <>Loading locations...</>
            ) : status === 'error' ? (
              <>Failed to load locations</>
            ) : (
              <Controller
                control={control}
                name="locationName"
                render={({ field: { onChange, onBlur, value: locationName } }) => {
                  return (
                    <Select
                      id="locationName"
                      onChange={onChange}
                      onBlur={onBlur}
                      placeholder="Location Name"
                      value={locationName}
                    >
                      {locationsAndEndpoints?.locations.map((location, i) => (
                        <Select.Option key={i} value={location.name} disabled={location?.isCold}>
                          {renderLocation(location)}
                        </Select.Option>
                      ))}
                    </Select>
                  );
                }}
              />
            )
          }
        />
      </FormSection>
    </Form>
  );
}

export default EndpointCreate;
