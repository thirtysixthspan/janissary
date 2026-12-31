import { captureCopiedText } from './clipboard-captures';

function copyThroughEvent(text: string): boolean {
  if (typeof document.execCommand !== 'function') return false;
  let handled = false;
  function onCopy(event: ClipboardEvent) {
    if (!event.clipboardData) return;
    event.clipboardData.setData('text/plain', text);
    event.preventDefault();
    event.stopImmediatePropagation();
    handled = true;
  }
  globalThis.addEventListener('copy', onCopy, { capture: true, once: true });
  try {
    return document.execCommand('copy') && handled;
  } catch {
    return false;
  } finally {
    globalThis.removeEventListener('copy', onCopy, true);
  }
}

async function writeClipboardText(text: string): Promise<boolean> {
  if (copyThroughEvent(text)) return true;
  try {
    const permission = await navigator.permissions.query({ name: 'clipboard-write' as PermissionName });
    if (permission?.state !== 'granted') return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function copyText(text: string): void {
  void tryCopyText(text);
}

export async function tryCopyText(text: string): Promise<boolean> {
  if (!text) return false;
  const written = writeClipboardText(text);
  captureCopiedText(text);
  return written;
}
