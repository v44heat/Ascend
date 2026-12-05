import { Button } from './Button';
import { Dialog } from './Dialog';

/** Cancel receives initial focus so that Enter never confirms by accident. */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  destructive = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog label={title} onClose={onCancel}>
      <div className="p-5">
        <h2 className="font-display text-base font-semibold">{title}</h2>
        <p className="mt-2 text-[13px] text-muted">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button data-autofocus onClick={onCancel}>
            Cancel
          </Button>
          <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
