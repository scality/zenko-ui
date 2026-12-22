/* eslint-disable */
import { useIsMutating } from 'react-query';
import { CustomModal as Modal } from './Modal';

type Props = {
  approve: () => unknown;
  cancel: () => void;
  show: boolean;
  isLoading?: boolean;
  titleText: React.ReactNode;
};

const DeleteConfirmation = ({ approve, cancel, show, titleText, isLoading }: Props) => {
  const isMutating = useIsMutating();
  const loading = isMutating > 0;

  if (!show) {
    return null;
  }

  return (
    <Modal
      close={cancel}
      isOpen={true}
      actions={{
        confirm: {
          label: 'Delete',
          variant: 'danger',
          onClick: () => approve(),
          disabled: loading || isLoading,
          isLoading,
        },
        cancel: { onClick: cancel },
      }}
      title="Confirmation"
    >
      {titleText}
    </Modal>
  );
};

export default DeleteConfirmation;
