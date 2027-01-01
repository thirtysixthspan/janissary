import { describe, expect, it, vi } from 'vitest';
import { editorHandlers } from './editor.js';
import type { Controller } from '../controller.js';
import type { SocketSender } from './rpc-handlers.js';

const makeController = () => ({
  syncEditorBuffer: vi.fn(),
  resyncEditorTab: vi.fn(),
  renameEditorFile: vi.fn(),
  commitEditorFile: vi.fn(),
  editorPersonas: vi.fn(() => ['reviewer']),
  editorSuggest: vi.fn(),
  saveFile: vi.fn(),
  editorPluginFailed: vi.fn(),
}) as unknown as Controller;

const send: SocketSender = vi.fn();

describe('editorHandlers', () => {
  it('routes editorSync to the controller', () => {
    const controller = makeController();
    const result = editorHandlers.editorSync(controller, { url: 'file:///a.ts', content: 'x' }, send);
    expect(controller.syncEditorBuffer).toHaveBeenCalledWith('file:///a.ts', 'x');
    expect(result).toBeUndefined();
  });

  it('routes resyncEditorTab to the controller', () => {
    const controller = makeController();
    const result = editorHandlers.resyncEditorTab(controller, { url: 'file:///a.ts' }, send);
    expect(controller.resyncEditorTab).toHaveBeenCalledWith('file:///a.ts');
    expect(result).toBeUndefined();
  });

  it('routes renameEditorFile to the controller', () => {
    const controller = makeController();
    const result = editorHandlers.renameEditorFile(controller, { url: '/open/1', name: 'plan.md' }, send);
    expect(controller.renameEditorFile).toHaveBeenCalledWith('/open/1', 'plan.md');
    expect(result).toBeUndefined();
  });

  it('routes commitEditorFile to the controller', () => {
    const controller = makeController();
    const result = editorHandlers.commitEditorFile(controller, { url: '/open/1', message: 'sync: notes.txt' }, send);
    expect(controller.commitEditorFile).toHaveBeenCalledWith('/open/1', 'sync: notes.txt');
    expect(result).toBeUndefined();
  });

  it('returns the editor persona names', () => {
    const controller = makeController();
    const result = editorHandlers.editorPersonas(controller, {}, send);
    expect(controller.editorPersonas).toHaveBeenCalledOnce();
    expect(result).toEqual({ names: ['reviewer'] });
  });

  it('routes saveFile to the controller with its expected hash absent', () => {
    const controller = makeController();
    editorHandlers.saveFile(controller, { url: 'file:///a.ts', content: 'x' }, send);
    expect(controller.saveFile).toHaveBeenCalledWith('file:///a.ts', 'x', undefined);
  });

  it('routes saveFile with the hash of the content the buffer last matched', () => {
    const controller = makeController();
    editorHandlers.saveFile(
      controller, { url: 'file:///a.ts', content: 'x', expectedHash: '1-abc' }, send,
    );
    expect(controller.saveFile).toHaveBeenCalledWith('file:///a.ts', 'x', '1-abc');
  });

  it('returns the promise saveFile produced, resolving with it', async () => {
    const controller = makeController();
    const saving = Promise.resolve();
    vi.mocked(controller.saveFile).mockReturnValueOnce(saving);
    const result = editorHandlers.saveFile(controller, { url: 'file:///a.ts', content: 'x' }, send);
    expect(result).toBe(saving);
    await expect(result).resolves.toBeUndefined();
  });

  it('returns the promise saveFile produced, rejecting with it', async () => {
    const controller = makeController();
    const saving = Promise.reject(new Error('disk full'));
    vi.mocked(controller.saveFile).mockReturnValueOnce(saving);
    const result = editorHandlers.saveFile(controller, { url: 'file:///a.ts', content: 'x' }, send);
    expect(result).toBe(saving);
    await expect(result).rejects.toThrow('disk full');
  });

  it('wraps editorSuggest in a promise resolving with the callback result', async () => {
    const controller = makeController();
    const params = { url: 'file:///a.ts', persona: 'reviewer', content: 'x', prompt: 'improve' };
    vi.mocked(controller.editorSuggest).mockImplementation((_params, callback) => {
      callback({ hunks: [{ anchor: 'x', replacement: 'y' }] });
    });
    const result = editorHandlers.editorSuggest(controller, params, send);
    expect(controller.editorSuggest).toHaveBeenCalledWith(params, expect.any(Function));
    await expect(result).resolves.toEqual({ hunks: [{ anchor: 'x', replacement: 'y' }] });
  });

  it('rejects the editorSuggest promise when the controller throws synchronously', async () => {
    const controller = makeController();
    const params = { url: 'file:///a.ts', persona: 'reviewer', content: 'x', prompt: 'improve' };
    vi.mocked(controller.editorSuggest).mockImplementation(() => {
      throw new Error('persona lookup failed');
    });
    const result = editorHandlers.editorSuggest(controller, params, send);
    await expect(result).rejects.toThrow('persona lookup failed');
  });

  it('reports an editor plugin failure and acknowledges', () => {
    const controller = makeController();
    const result = editorHandlers.editorPluginFailed(
      controller, { url: '/open/1', plugin: 'commenting', reason: 'broke' }, send,
    );
    expect(controller.editorPluginFailed).toHaveBeenCalledExactlyOnceWith('/open/1', 'commenting', 'broke');
    expect(result).toBeUndefined();
  });

  it('rejects malformed editor plugin failure reports without calling the controller', () => {
    const controller = makeController();
    expect(() => editorHandlers.editorPluginFailed(
      controller,
      { url: 'file:///a.ts', plugin: 7, reason: 'nope' } as never,
      send,
    )).toThrow('Invalid editorPluginFailed params');
    expect(controller.editorPluginFailed).not.toHaveBeenCalled();
  });
});
