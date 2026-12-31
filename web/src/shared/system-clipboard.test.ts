import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { copyText, tryCopyText } from './system-clipboard';
import { captureCopiedText, subscribeClipboardCopies } from './clipboard-captures';
import { stubSystemClipboard } from './clipboard.test.fixture';

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'execCommand');
});

function stubAsyncClipboard(state: PermissionState) {
  const query = vi.fn().mockResolvedValue({ state });
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { permissions: { query }, clipboard: { writeText } });
  return { query, writeText };
}

describe('copyText', () => {
  it('writes the text to the system clipboard', () => {
    const writeText = stubSystemClipboard();
    copyText('selected text');
    expect(writeText).toHaveBeenCalledWith('selected text');
  });

  it('writes nothing when there is no text', () => {
    const writeText = stubSystemClipboard();
    copyText('');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('does not throw when the browser withholds the clipboard', () => {
    vi.stubGlobal('navigator', {});
    expect(() => copyText('selected text')).not.toThrow();
  });

  it('publishes the copied text to a clipboard-captures subscriber', () => {
    stubSystemClipboard();
    const seen: string[] = [];
    const unsubscribe = subscribeClipboardCopies((text) => { seen.push(text); });

    copyText('from the editor');
    expect(seen).toEqual(['from the editor']);

    unsubscribe();
    copyText('after unsubscribe');
    expect(seen).toEqual(['from the editor']);
  });

  it('publishes nothing for an empty copy', () => {
    stubSystemClipboard();
    const seen: string[] = [];
    const unsubscribe = subscribeClipboardCopies((text) => { seen.push(text); });

    copyText('');
    expect(seen).toEqual([]);

    unsubscribe();
  });

  it('gives every subscriber the copy even when one throws', () => {
    stubSystemClipboard();
    const seen: string[] = [];
    const first = subscribeClipboardCopies(() => { throw new Error('subscriber is broken'); });
    const second = subscribeClipboardCopies((text) => { seen.push(text); });

    expect(() => copyText('still delivered')).not.toThrow();
    expect(seen).toEqual(['still delivered']);

    first();
    second();
  });

  it('leaves a later registration in place when an earlier one unsubscribes', () => {
    const first = subscribeClipboardCopies(() => {});
    const seen: string[] = [];
    const second = subscribeClipboardCopies((text) => { seen.push(text); });

    first();
    captureCopiedText('after the first left');

    expect(seen).toEqual(['after the first left']);
    second();
  });
});

describe('tryCopyText', () => {
  it('copies plain text without a permission check or disturbing the focused selection', async () => {
    const { query, writeText } = stubAsyncClipboard('prompt');
    const copied = stubSystemClipboard();
    const field = document.createElement('textarea');
    document.body.append(field);
    onTestFinished(() => { field.remove(); });
    field.value = 'unrelated selection';
    field.focus();
    field.setSelectionRange(2, 6);

    await expect(tryCopyText('a\tb\n<c>')).resolves.toBe(true);

    expect(copied).toHaveBeenCalledExactlyOnceWith('a\tb\n<c>');
    expect(query).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field);
    expect([field.selectionStart, field.selectionEnd]).toEqual([2, 6]);
  });

  it.each(['prompt', 'denied'] as const)('skips the async write when permission is %s', async (state) => {
    const { query, writeText } = stubAsyncClipboard(state);
    Object.defineProperty(document, 'execCommand', { value: () => false, configurable: true });

    await expect(tryCopyText('background copy')).resolves.toBe(false);

    expect(query).toHaveBeenCalledExactlyOnceWith({ name: 'clipboard-write' });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('does not request access when the browser cannot check permission', async () => {
    const writeText = vi.fn();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(tryCopyText('background copy')).resolves.toBe(false);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('skips the write when the permission query rejects', async () => {
    const { query, writeText } = stubAsyncClipboard('granted');
    query.mockRejectedValue(new TypeError('unsupported permission'));
    await expect(tryCopyText('background copy')).resolves.toBe(false);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('uses an existing grant when the copy command is unavailable', async () => {
    const { writeText } = stubAsyncClipboard('granted');
    await expect(tryCopyText('terminal output')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledExactlyOnceWith('terminal output');
  });

  it('leaves the next browser copy alone after the command throws', async () => {
    stubAsyncClipboard('prompt');
    Object.defineProperty(document, 'execCommand', {
      value: () => { throw new Error('copy unavailable'); },
      configurable: true,
    });
    await expect(tryCopyText('stale text')).resolves.toBe(false);

    const event = new Event('copy', { bubbles: true, cancelable: true });
    const setData = vi.fn();
    Object.defineProperty(event, 'clipboardData', { value: { setData } });
    expect(document.dispatchEvent(event)).toBe(true);
    expect(setData).not.toHaveBeenCalled();
  });

  it('reports failure when the command succeeds without delivering a copy event', async () => {
    stubAsyncClipboard('denied');
    Object.defineProperty(document, 'execCommand', { value: () => true, configurable: true });
    await expect(tryCopyText('unhandled')).resolves.toBe(false);
  });

  it('records copies in order when an earlier permission check is pending', async () => {
    stubAsyncClipboard('denied');
    const seen: string[] = [];
    onTestFinished(subscribeClipboardCopies((text) => { seen.push(text); }));

    const first = tryCopyText('first');
    copyText('second');
    await expect(first).resolves.toBe(false);
    expect(seen).toEqual(['first', 'second']);
  });

  it('resolves true after writing the text to the system clipboard', async () => {
    const writeText = stubSystemClipboard();
    await expect(tryCopyText('selected text')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('selected text');
  });

  it('resolves false without throwing when the browser withholds the clipboard', async () => {
    vi.stubGlobal('navigator', {});
    await expect(tryCopyText('selected text')).resolves.toBe(false);
  });

  it('resolves false when the clipboard refuses the write', async () => {
    const { writeText } = stubAsyncClipboard('granted');
    writeText.mockRejectedValue(new Error('denied'));
    await expect(tryCopyText('selected text')).resolves.toBe(false);
    expect(writeText).toHaveBeenCalledExactlyOnceWith('selected text');
  });

  it('publishes the copied text exactly once on a successful write', async () => {
    stubSystemClipboard();
    const seen: string[] = [];
    const unsubscribe = subscribeClipboardCopies((text) => { seen.push(text); });

    await tryCopyText('from the editor');

    expect(seen).toEqual(['from the editor']);
    unsubscribe();
  });

  it('publishes the copied text exactly once even when the clipboard refuses the write', async () => {
    vi.stubGlobal('navigator', { permissions: { query: vi.fn().mockResolvedValue({ state: 'denied' }) } });
    const seen: string[] = [];
    const unsubscribe = subscribeClipboardCopies((text) => { seen.push(text); });

    await expect(tryCopyText('from the grid')).resolves.toBe(false);

    expect(seen).toEqual(['from the grid']);
    unsubscribe();
  });

  it('resolves false and publishes nothing for an empty copy', async () => {
    const writeText = stubSystemClipboard();
    const seen: string[] = [];
    const unsubscribe = subscribeClipboardCopies((text) => { seen.push(text); });

    await expect(tryCopyText('')).resolves.toBe(false);

    expect(writeText).not.toHaveBeenCalled();
    expect(seen).toEqual([]);
    unsubscribe();
  });
});
