import type { JSX } from 'react';
import { useModalError } from '../ErrorProvider';
import { CustomModal as Modal } from './Modal';

const ErrorHandlerModal = () => {
  const { modalError, clearModalError } = useModalError();

  if (!modalError) {
    return null;
  }

  return <DumbErrorModal errorMessage={modalError} isOpen={true} close={clearModalError} />;
};

export const DumbErrorModal = ({
  close,
  isOpen,
  errorMessage,
}: {
  close: () => void;
  isOpen: boolean;
  errorMessage: string | JSX.Element | null;
}) => (
  <Modal close={close} actions={{ confirm: { label: 'Close', onClick: close } }} isOpen={isOpen} title="Error">
    {errorMessage}
  </Modal>
);

export default ErrorHandlerModal;
