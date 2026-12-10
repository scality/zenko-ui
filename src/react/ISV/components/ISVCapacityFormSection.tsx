import { FormGroup, Stack } from '@scality/core-ui';
import { Input, Select } from '@scality/core-ui/dist/next';
import { useShellHooks } from '@scality/module-federation';

import { useEffect } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { useXcoreRuntimeConfig } from '../../next-architecture/ui/ConfigProvider';
import { FIELD_CONTENT_STRETCH } from '../../ui-elements/responsive';
import { type LoadStatus, toLoadStatus } from '../../utils/queryStatus';
import { unitChoices } from '../constants';
import { useCapacityUnit } from '../hooks/useCapacityUnit';
import { CapacityTooltip } from './shared/PlatformTooltips';

type XCoreConfig = {
  spec: {
    selfConfiguration: {
      url: string;
      url_alertmanager: string;
      url_prometheus: string;
      url_grafana: string;
    };
  };
};
type ClusterCapacityStatus = LoadStatus | 'pending';
type UseClusterCapacityHooks = (
  xCoreConfig: XCoreConfig,
  getToken: () => Promise<string | null>,
) => {
  clusterCapacity: number;
  clusterCapacityStatus: ClusterCapacityStatus;
};

export const CapacityFormWithXcore = ({
  useClusterCapacity,
  index,
  bucketNumber,
}: {
  useClusterCapacity: UseClusterCapacityHooks;
  index: number;
  bucketNumber: number;
}) => {
  const { useAuth } = useShellHooks();
  const { getToken } = useAuth();
  const xCoreConfig = useXcoreRuntimeConfig();
  const { clusterCapacity, clusterCapacityStatus: libraryStatus } = useClusterCapacity(xCoreConfig, getToken);
  const clusterCapacityStatus = toLoadStatus({ status: libraryStatus });
  const { setValue } = useFormContext();

  const safeCapacity =
    clusterCapacityStatus === 'success' &&
    typeof clusterCapacity === 'number' &&
    !isNaN(clusterCapacity) &&
    isFinite(clusterCapacity) &&
    bucketNumber > 0
      ? clusterCapacity * (0.8 / bucketNumber)
      : 0;
  const { capacityValue, capacityUnit } = useCapacityUnit(safeCapacity);

  useEffect(() => {
    if (clusterCapacityStatus === 'success' && safeCapacity > 0) {
      setValue(`buckets.${index}.capacity`, capacityValue);
      setValue(`buckets.${index}.capacityUnit`, capacityUnit);
    }
  }, [clusterCapacityStatus, bucketNumber, index, setValue, capacityValue, capacityUnit]);

  return <CapacityFormSection index={index} />;
};

export const CapacityFormSection = ({ autoFocusEnabled, index }: { autoFocusEnabled?: boolean; index: number }) => {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext();

  return (
    <FormGroup
      id={`buckets.${index}.capacity`}
      label="Repository capacity"
      error={errors.buckets?.[index]?.capacity?.message?.toString() ?? ''}
      helpErrorPosition="bottom"
      labelHelpTooltip={<CapacityTooltip />}
      content={
        <Stack direction="horizontal" style={FIELD_CONTENT_STRETCH}>
          <Input
            id={`buckets.${index}.capacity`}
            type="number"
            size="1/3"
            min={1}
            max={1024}
            step={0.01}
            autoFocus={autoFocusEnabled}
            {...register(`buckets.${index}.capacity`)}
          />
          <Controller
            name={`buckets.${index}.capacityUnit`}
            control={control}
            render={({ field: { value, onChange } }) => {
              return (
                <>
                  <Select
                    menuPosition="fixed"
                    id={`buckets.${index}.capacityUnit`}
                    aria-label="Capacity unit"
                    onChange={onChange}
                    value={value}
                    size="1/3"
                  >
                    {Object.entries(unitChoices).map(([key]) => {
                      return (
                        <Select.Option key={key} value={key}>
                          {key}
                        </Select.Option>
                      );
                    })}
                  </Select>
                </>
              );
            }}
          ></Controller>
        </Stack>
      }
    />
  );
};
