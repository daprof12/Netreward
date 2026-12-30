import Modal from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';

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
        <Button type="button" data-autofocus onClick={onClose} variant="secondary" className="flex-1">Stay</Button>
        <Button type="button" onClick={() => { onConfirm(); onClose(); }} variant="danger" className="flex-1">Sign out</Button>
      </div>
    </Modal>
  );
}
