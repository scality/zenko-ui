import { useCallback, useMemo, useState } from 'react';
import { useLocation } from 'react-router';
import { AccountRoleSelectModal } from '../account/AccountRoleSelectButtonAndModal';
import { useAuthError, useAuthFailure } from '../ErrorProvider';
import { CustomModal as Modal } from './Modal';

const DEFAULT_MESSAGE = 'We need to log you in.';

const ReauthDialog = () => {
  const { pathname } = useLocation();
  const { authError } = useAuthError();
  const { authFailure: needReauth } = useAuthFailure();
  const [isAccountSelectOpen, setIsAccountSelectOpen] = useState(false);

  const openAccountSelect = useCallback(() => setIsAccountSelectOpen(true), []);
  const closeAccountSelect = useCallback(() => setIsAccountSelectOpen(false), []);
  const actions = useMemo(
    () => ({ confirm: { label: 'Switch Account', icon: 'Account' as const, onClick: openAccountSelect } }),
    [openAccountSelect],
  );

  const errorMessage = authError ? (pathname.indexOf('/accounts') !== -1 ? 'Access denied' : authError) : null;

  if (!needReauth) {
    return null;
  }

  return (
    <>
      <Modal
        close={() => {
          window.location.reload();
        }}
        actions={actions}
        isOpen={true}
        title="Authentication Error"
      >
        {errorMessage || DEFAULT_MESSAGE}
      </Modal>
      <AccountRoleSelectModal isOpen={isAccountSelectOpen} close={closeAccountSelect} />
    </>
  );
};

export default ReauthDialog;
