import { Stack, Text } from '@scality/core-ui';
import { ShellHooksProvider } from '@scality/module-federation';
import { useState } from 'react';
import type { ShellAlerts, ShellHooks } from 'shell/compiled-types/src/hooks/useShellHooks';
import { useISVNavigation } from '../../hooks/useISVNavigation';
import type { ISVCardConfig } from '../../types';
import { ArtescaLogo } from '../ArtescaLogo';
import { ISVWideModal } from '../shared/StyledComponents';
import { ISVModalContent } from './ISVModal';

type ISVConnectorModalProps = {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  shellHooks: ShellHooks;
  shellAlerts: ShellAlerts;
};

const ISVConnectorModalInternal = ({
  isOpen,
  setIsOpen,
}: Pick<ISVConnectorModalProps, 'isOpen' | 'setIsOpen'>) => {
  const [selectedISV, setSelectedISV] = useState<ISVCardConfig>(null);
  const { navigate } = useISVNavigation(selectedISV);

  const handleContinueClick = () => {
    setIsOpen(false);
    navigate();
  };

  return (
    <ISVWideModal
      title={
        <Stack direction="horizontal" gap="r8">
          <Text variant="Large">Select an ISV</Text> <ArtescaLogo />
        </Stack>
      }
      isOpen={isOpen}
      actions={{
        confirm: {
          label: selectedISV ? (selectedISV.assistant ? 'Continue to assistant' : 'Continue to account') : 'Continue',
          icon: 'Arrow-right',
          disabled: !selectedISV,
          onClick: handleContinueClick,
        },
        cancel: { label: 'Skip', onClick: () => setIsOpen(false) },
      }}
    >
      <ISVModalContent selectedISV={selectedISV} setSelectedISV={setSelectedISV} />
    </ISVWideModal>
  );
};

export default function ISVConnectorModal({ shellHooks, shellAlerts, ...rest }: ISVConnectorModalProps) {
  return (
    <ShellHooksProvider shellHooks={shellHooks} shellAlerts={shellAlerts}>
      <ISVConnectorModalInternal {...rest} />
    </ShellHooksProvider>
  );
}
