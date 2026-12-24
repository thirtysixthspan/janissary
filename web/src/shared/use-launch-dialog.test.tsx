import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React, { useEffect, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useLaunchDialog } from './use-launch-dialog';

function Dialog({
  hadRemembered = false,
  canSubmit = true,
  onCancel,
  onCreate,
  yieldsKey,
}: {
  hadRemembered?: boolean;
  canSubmit?: boolean;
  onCancel: () => void;
  onCreate: () => void;
  yieldsKey?: (event: KeyboardEvent) => boolean;
}) {
  const { dialogRef, submitButtonRef } = useLaunchDialog(
    onCancel,
    onCreate,
    canSubmit,
    hadRemembered,
    yieldsKey,
  );
  return (
    <div ref={dialogRef} tabIndex={-1}>
      <input aria-label="Label" />
      <button ref={submitButtonRef}>Create</button>
    </div>
  );
}

// Opens a remembered dialog from a timer, the way a server message does. React runs a passive effect
// together with the commit only for an update made inside an input event, so this is the case that can lag.
// `onSettled` runs in the parent's passive effect, which React runs after every one the dialog left.
function LateDialog({ onSettled }: { onSettled?: () => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => { setOpen(true); }, 0);
    return () => { clearTimeout(timer); };
  }, []);
  useEffect(() => { if (open) onSettled?.(); }, [open, onSettled]);
  return open ? <Dialog {...makeCallbacks()} hadRemembered /> : null;
}

function makeCallbacks() {
  return { onCancel: vi.fn(), onCreate: vi.fn() };
}

describe('useLaunchDialog', () => {
  it('calls only the cancel callback on Escape', () => {
    const callbacks = makeCallbacks();
    render(<Dialog {...callbacks} />);

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(callbacks.onCancel).toHaveBeenCalledOnce();
    expect(callbacks.onCreate).not.toHaveBeenCalled();
  });

  it('calls the create callback on Enter when submission is allowed', () => {
    const callbacks = makeCallbacks();
    render(<Dialog {...callbacks} />);

    fireEvent.keyDown(document, { key: 'Enter' });

    expect(callbacks.onCreate).toHaveBeenCalledOnce();
  });

  it('does not call create on Enter when submission is disallowed', () => {
    const callbacks = makeCallbacks();
    render(<Dialog {...callbacks} canSubmit={false} />);

    fireEvent.keyDown(document, { key: 'Enter' });

    expect(callbacks.onCreate).not.toHaveBeenCalled();
  });

  it('lets Enter and Escape through when yieldsKey returns true', () => {
    const callbacks = makeCallbacks();
    render(<Dialog {...callbacks} yieldsKey={() => true} />);

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    globalThis.dispatchEvent(escape);
    globalThis.dispatchEvent(enter);

    expect(escape.defaultPrevented).toBe(false);
    expect(enter.defaultPrevented).toBe(false);
    expect(callbacks.onCancel).not.toHaveBeenCalled();
    expect(callbacks.onCreate).not.toHaveBeenCalled();
  });

  it('keeps the normal handling when yieldsKey returns false', () => {
    const callbacks = makeCallbacks();
    render(<Dialog {...callbacks} yieldsKey={() => false} />);

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    globalThis.dispatchEvent(escape);
    globalThis.dispatchEvent(enter);

    expect(escape.defaultPrevented).toBe(true);
    expect(enter.defaultPrevented).toBe(true);
    expect(callbacks.onCancel).toHaveBeenCalledOnce();
    expect(callbacks.onCreate).toHaveBeenCalledOnce();
  });

  it('focuses the submit button on mount when a remembered selection was restored', () => {
    render(<Dialog {...makeCallbacks()} hadRemembered />);

    expect(screen.getByRole('button', { name: 'Create' })).toHaveFocus();
  });

  it('holds focus on the submit button from the moment a remembered dialog appears', async () => {
    render(<LateDialog />);

    // `waitFor` checks again as soon as the page changes, so this reads the state at the commit.
    const focusedOnArrival = await waitFor(() => {
      const submit = screen.getByRole('button', { name: 'Create' });
      return document.activeElement === submit;
    });

    expect(focusedOnArrival).toBe(true);
  });

  it('leaves focus in a field the user moves to the moment a remembered dialog appears', async () => {
    const onSettled = vi.fn();
    render(<LateDialog onSettled={onSettled} />);

    await waitFor(() => { screen.getByLabelText('Label').focus(); });
    await waitFor(() => { expect(onSettled).toHaveBeenCalledOnce(); });

    expect(screen.getByLabelText('Label')).toHaveFocus();
  });

  it('leaves the submit button unfocused when nothing was remembered', () => {
    render(<Dialog {...makeCallbacks()} />);

    expect(screen.getByRole('button', { name: 'Create' })).not.toHaveFocus();
  });

  it('uses the latest callbacks after rerender', () => {
    const first = makeCallbacks();
    const second = makeCallbacks();
    const { rerender } = render(<Dialog {...first} />);

    rerender(<Dialog {...second} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.keyDown(document, { key: 'Enter' });

    expect(first.onCancel).not.toHaveBeenCalled();
    expect(first.onCreate).not.toHaveBeenCalled();
    expect(second.onCancel).toHaveBeenCalledOnce();
    expect(second.onCreate).toHaveBeenCalledOnce();
  });
});
