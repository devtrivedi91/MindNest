import { useEffect, useId, useRef } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const result = dialog.returnValue;
    dialog.returnValue = '';
    if (result === 'confirm') {
      onConfirm();
    } else {
      onCancel();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby={titleId}
      onClose={handleClose}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      <h1 id={titleId}>{title}</h1>
      <p style={{ color: 'var(--text-muted)', marginTop: 0 }}>{description}</p>
      <form method="dialog" className="row" style={{ justifyContent: 'flex-end' }}>
        <button
          type="submit"
          value="cancel"
          className="btn"
          autoFocus={destructive}
        >
          {cancelLabel}
        </button>
        <button
          type="submit"
          value="confirm"
          className={`btn ${destructive ? 'btn-danger' : 'btn-primary'}`}
        >
          {confirmLabel}
        </button>
      </form>
    </dialog>
  );
}
