import { type SyntheticEvent, useLayoutEffect, useRef } from 'react';

/**
 * Shows a native `<dialog>` as modal while `open` holds: the keyboard stays inside it, and comes back
 * to where it was once it closes. Escape, or the back button of a phone, only asks through
 * `onClose`: the app decides when it closes. Spread the result on the `<dialog>`.
 */
export function useModalDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  // Before the page is painted: the content goes with the dialog, never shown without it.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (open && dialog?.open === false) {
      dialog.showModal();
    } else if (!open && dialog?.open === true) {
      dialog.close();
    }
  }, [open]);
  const onCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    onClose();
  };
  return { ref, onCancel };
}
