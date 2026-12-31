import { onTestFinished, vi } from 'vitest';

export function stubSystemClipboard() {
  const writeText = vi.fn<(text: string) => void>();
  function execCommand(command: string) {
    if (command !== 'copy') return false;
    const event = new Event('copy', { bubbles: true, cancelable: true });
    const setData = (type: string, text: string) => {
      if (type === 'text/plain') writeText(text);
    };
    Object.defineProperty(event, 'clipboardData', { value: { setData } });
    return !document.dispatchEvent(event);
  }
  Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
  onTestFinished(() => { Reflect.deleteProperty(document, 'execCommand'); });
  return writeText;
}
