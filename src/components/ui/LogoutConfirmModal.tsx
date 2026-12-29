import Modal from '@/components/ui/Modal';

interface LogoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export default function LogoutConfirmModal({ isOpen, onClose, onConfirm }: LogoutConfirmModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Sign out?">
      <p className="text-sm text-text-secondary mb-5">You need your password to come back. A PIN or fingerprint set in this browser is removed.</p>
      <div className="flex gap-3">
        <button type="button" data-autofocus onClick={onClose} className="btn btn-secondary flex-1">Stay</button>
        <button type="button" onClick={() => { onConfirm(); onClose(); }} className="btn btn-danger flex-1">Sign out</button>
      </div>
    </Modal>
  );
}
