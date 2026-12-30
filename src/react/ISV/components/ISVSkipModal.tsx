import { Modal } from '@scality/core-ui';
import type { JSX } from 'react';
import styled from 'styled-components';

type ISVSkipModalProps = {
  isOpen: boolean;
  close: () => void;
  exitAction: () => void;
  modalContent: JSX.Element;
  title: string;
};

const ModalContent = styled.div`
  max-width: 30rem;
`;

export const ISVSkipModal = ({ isOpen, close, title, exitAction, modalContent }: ISVSkipModalProps) => {
  return (
    <Modal
      isOpen={isOpen}
      actions={{
        confirm: {
          label: 'Exit configuration',
          variant: 'danger',
          onClick: () => {
            close();
            exitAction();
          },
        },
        cancel: { onClick: close },
      }}
      title={title}
    >
      <ModalContent>{modalContent}</ModalContent>
    </Modal>
  );
};
