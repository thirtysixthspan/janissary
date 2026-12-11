import { ConfirmDialog } from '../api';

// Shown when Backspace/Delete is pressed on a selected row, before the timer is cancelled in its
// owning tab. Uses the host's published confirm dialog so the keyboard contract and the modal
// registration window shortcuts consult come from the one shared shell.
type Properties = { id: string; onConfirm: () => void; onCancel: () => void };

export function DeleteScheduleDialog({ id, onConfirm, onCancel }: Properties) {
  return (
    <ConfirmDialog
      title={`Delete schedule "${id}"?`}
      confirmLabel="Delete"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
