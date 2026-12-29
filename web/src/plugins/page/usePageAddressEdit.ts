import { useRef, useState } from 'react';

// Editing the address in the header: a draft starts from the current address, and committing it
// navigates only when it names somewhere else. Escape removes the input, and the blur that follows
// would commit the draft, so a cancel is remembered in a ref that `commit` checks first.
export function usePageAddressEdit(address: string, navigate: (url: string) => void) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const cancelledRef = useRef(false);

  const startEdit = () => { cancelledRef.current = false; setDraft(address); setEditing(true); };
  const commit = () => {
    if (cancelledRef.current) return;
    setEditing(false);
    const target = draft.trim();
    if (target && target !== address) navigate(target);
  };
  const cancel = () => { cancelledRef.current = true; setEditing(false); };

  return { editing, draft, setDraft, startEdit, commit, cancel };
}
