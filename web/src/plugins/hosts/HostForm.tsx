import React, { useEffect, useRef, useState } from 'react';
import type { HostRow } from '@shared/plugins/hosts/shared';
import { ModalDialog, useDialogKeyboard, type TabPluginClientCapabilities } from '../api';
import { nextFocus } from './form-focus';
import { useHostSave } from './useHostSave';

type Properties = {
  initial?: HostRow;
  intent: TabPluginClientCapabilities['intent'];
  onSaved: (name: string) => void;
  onCancel: () => void;
};

type Fields = { name: string; user: string; destination: string; path: string };

export function HostForm({ initial, intent, onSaved, onCancel }: Properties) {
  const [fields, setFields] = useState<Fields>({
    name: initial?.name ?? '',
    user: initial?.user ?? '',
    destination: initial?.destination ?? '',
    path: initial?.path ?? '',
  });
  const { pending, error, clearError, save } = useHostSave(intent, onSaved);
  const dialogRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  const setField = (key: keyof Fields) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setFields((current) => ({ ...current, [key]: event.target.value }));
    clearError();
  };

  const dismiss = () => { if (!pending) onCancel(); };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save(fields, initial?.name);
  };

  useDialogKeyboard(dialogRef, (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      dismiss();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [
      ...(formRef.current?.querySelectorAll<HTMLElement>('input:not(:disabled), button:not(:disabled)') ?? []),
    ];
    if (focusable.length === 0) return;
    const at = focusable.indexOf(document.activeElement as HTMLElement);
    event.preventDefault();
    event.stopPropagation();
    focusable[nextFocus(at, focusable.length, event.shiftKey)].focus();
  });

  useEffect(() => { nameRef.current?.focus(); }, []);

  return (
    <ModalDialog
      dialogRef={dialogRef}
      title={initial === undefined ? 'New host' : `Edit host ${initial.name}`}
      className="host-form"
    >
      <form ref={formRef} onSubmit={submit}>
        <label>
          Name
          <input ref={nameRef} value={fields.name} onChange={setField('name')} />
        </label>
        <label>
          User
          <input value={fields.user} placeholder="optional" onChange={setField('user')} />
        </label>
        <label>
          Destination
          <input value={fields.destination} placeholder="host[:port]" onChange={setField('destination')} />
        </label>
        <label>
          Path
          <input value={fields.path} placeholder="optional" onChange={setField('path')} />
        </label>
        {error !== null && <div className="host-form-error">{error}</div>}
        <div className="modal-actions">
          <button type="submit" className="modal-button" disabled={pending}>Save</button>
          <button type="button" className="modal-button" onClick={dismiss}>Cancel</button>
        </div>
      </form>
    </ModalDialog>
  );
}
