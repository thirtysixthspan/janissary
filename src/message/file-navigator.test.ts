import { describe, it, expect, vi } from 'vitest';
import { fileNavigatorHandlers } from './file-navigator.js';
import type { Controller } from '../controller.js';
import type { SocketSender } from './rpc-handlers.js';

// @ts-expect-error A scalar move handler must not return an unrelated rename conflict shape.
const wrongMoveReply: (typeof fileNavigatorHandlers)['moveFileNavigatorItem'] = () => ({ conflict: true });
void wrongMoveReply;

const send: SocketSender = vi.fn();

const makeController = () =>
  ({
    managers: {},
    reportFileNavigatorSelection: vi.fn(),
    renameFileNavigatorItem: vi.fn(),
    pasteFileNavigatorItems: vi.fn(() => ({ total: 0, failedPaths: [] })),
    fileNavigatorOpeners: vi.fn(() => ({ choices: [] })),
    openFileNavigatorFor: vi.fn(),
    revealInFileNavigator: vi.fn(),
    fileNavigatorRevealApplied: vi.fn(),
  }) as unknown as Controller;

describe('fileNavigatorHandlers', () => {
  it('routes reportFileNavigatorSelection through the controller façade', () => {
    const controller = makeController();
    const navigators = [{ label: 'navigator', cursor: 'src/a.ts', anchor: 'src', selected: ['src', 'src/a.ts'] }];

    const result = fileNavigatorHandlers.reportFileNavigatorSelection(
      controller, { id: 4, navigators }, send,
    );

    expect(controller.reportFileNavigatorSelection).toHaveBeenCalledWith(4, navigators);
    expect(result).toBeUndefined();
  });

  it('routes renameFileNavigatorItem through the controller façade and returns the result', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.renameFileNavigatorItem(controller, {
      label: 'files', relPath: 'src/a.ts', newName: 'b.ts',
    }, send);
    expect(controller.renameFileNavigatorItem).toHaveBeenCalledWith('files', 'src/a.ts', 'b.ts', undefined);
    expect(result).toBeUndefined();
  });

  it('routes pasteFileNavigatorItems through the deferred rpc-reply path with the batch result', () => {
    const controller = makeController();
    (controller.pasteFileNavigatorItems as ReturnType<typeof vi.fn>).mockReturnValue({ total: 1, failedPaths: [] });
    const result = fileNavigatorHandlers.pasteFileNavigatorItems(controller, {
      label: 'files', sources: ['/a/b.txt'], destinationPath: 'dest', mode: 'copy',
    }, send);
    expect(controller.pasteFileNavigatorItems).toHaveBeenCalledWith('files', ['/a/b.txt'], 'dest', 'copy', undefined);
    expect(result).toEqual({ total: 1, failedPaths: [] });
  });

  it('routes fileNavigatorOpeners through the controller façade and replies with its result', () => {
    const controller = makeController();
    (controller.fileNavigatorOpeners as ReturnType<typeof vi.fn>).mockReturnValue({ command: 'edit', choices: [] });
    const result = fileNavigatorHandlers.fileNavigatorOpeners(controller, {
      label: 'files', relPath: 'src/a.ts', edit: true,
    }, send);
    expect(controller.fileNavigatorOpeners).toHaveBeenCalledWith('files', 'src/a.ts', true, undefined);
    expect(result).toEqual({ command: 'edit', choices: [] });
  });

  it('routes openFileNavigatorFor to the controller', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.openFileNavigatorFor(controller, { label: 'janus' }, send);
    expect(controller.openFileNavigatorFor).toHaveBeenCalledWith('janus');
    expect(result).toBeUndefined();
  });

  it('routes revealInFileNavigator to the controller', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.revealInFileNavigator(
      controller, { label: 'editor', requestOrder: 9 }, send,
    );
    expect(controller.revealInFileNavigator).toHaveBeenCalledWith('editor', 9);
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorRevealApplied to the controller', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.fileNavigatorRevealApplied(
      controller, { label: 'files', revision: 4 }, send,
    );
    expect(controller.fileNavigatorRevealApplied).toHaveBeenCalledWith('files', 4);
    expect(result).toBeUndefined();
  });
});

// A controller whose every method is its own recorder, so a case can be checked for the call it makes
// without stubbing a result the case is not about, and can tell which method was called. Kept separate
// from the stub above, which exists to give four particular methods a return value.
function makeRecording() {
  return {
    managers: {},
    fileNavigatorSetDetail: vi.fn(),
    fileNavigatorOpen: vi.fn(),
    fileNavigatorCreateFile: vi.fn(),
    fileNavigatorCreateDirectory: vi.fn(),
    fileNavigatorSelectionAction: vi.fn(),
    runFileNavigatorSelectionAction: vi.fn(),
    pasteFileNavigatorItems: vi.fn(),
  } as unknown as Controller;
}

describe('fileNavigatorHandlers cases with no answer', () => {
  it('routes fileNavigatorSetDetail and acknowledges', () => {
    const controller = makeRecording();
    const result = fileNavigatorHandlers.fileNavigatorSetDetail(
      controller, { label: 'files', details: 'modified' }, send,
    );
    expect(controller.fileNavigatorSetDetail).toHaveBeenCalledExactlyOnceWith('files', 'modified');
    expect(result).toBeUndefined();
  });

  it('routes runFileNavigatorSelectionAction and acknowledges', () => {
    // Fire-and-forget: what the action produces is the plugin's own tab, not a reply.
    const controller = makeRecording();
    const result = fileNavigatorHandlers.runFileNavigatorSelectionAction(
      controller, { label: 'files', paths: ['a.mp3'], action: 'queue' }, send,
    );
    expect(controller.runFileNavigatorSelectionAction).toHaveBeenCalledExactlyOnceWith('files', ['a.mp3'], 'queue');
    expect(result).toBeUndefined();
  });
});

describe('fileNavigatorHandlers cases that reply', () => {
  it('replies with the opener resolution fileNavigatorOpen produced', () => {
    const controller = makeRecording();
    (controller.fileNavigatorOpen as ReturnType<typeof vi.fn>).mockReturnValue('files-1:3');
    const result = fileNavigatorHandlers.fileNavigatorOpen(controller, {
      label: 'files', relPath: 'src/a.ts', command: 'edit',
    }, send);
    expect(controller.fileNavigatorOpen).toHaveBeenCalledExactlyOnceWith('files', 'src/a.ts', 'edit');
    expect(result).toBe('files-1:3');
  });

  it('replies with the path fileNavigatorCreateFile produced', () => {
    const controller = makeRecording();
    (controller.fileNavigatorCreateFile as ReturnType<typeof vi.fn>).mockReturnValue('src/new.ts');
    const result = fileNavigatorHandlers.fileNavigatorCreateFile(controller, {
      label: 'files-1', destination: 'src/new.ts',
    }, send);
    expect(controller.fileNavigatorCreateFile).toHaveBeenCalledExactlyOnceWith('files-1', 'src/new.ts');
    expect(result).toBe('src/new.ts');
  });

  it('turns a fileNavigatorCreateDirectory controller result of undefined into null', async () => {
    const controller = makeRecording();
    const result = fileNavigatorHandlers.fileNavigatorCreateDirectory(controller, {
      label: 'files-1', destination: 'src/new',
    }, send);
    expect(controller.fileNavigatorCreateDirectory).toHaveBeenCalledExactlyOnceWith('files-1', 'src/new');
    expect(result).toBeNull();

    const asyncController = makeRecording();
    (asyncController.fileNavigatorCreateDirectory as ReturnType<typeof vi.fn>).mockResolvedValue(undefined);
    const asyncResult = fileNavigatorHandlers.fileNavigatorCreateDirectory(asyncController, {
      label: 'files-1', destination: 'src/new',
    }, send);
    await expect(asyncResult).resolves.toBeNull();
  });

  it('replies with the path fileNavigatorCreateDirectory produced', () => {
    const controller = makeRecording();
    (controller.fileNavigatorCreateDirectory as ReturnType<typeof vi.fn>).mockReturnValue('src/new');
    const result = fileNavigatorHandlers.fileNavigatorCreateDirectory(controller, {
      label: 'files-1', destination: 'src/new',
    }, send);
    expect(controller.fileNavigatorCreateDirectory).toHaveBeenCalledExactlyOnceWith('files-1', 'src/new');
    expect(result).toBe('src/new');
  });

  it('replies with the selection action, or with null when none applies', () => {
    const offered = makeRecording();
    (offered.fileNavigatorSelectionAction as ReturnType<typeof vi.fn>)
      .mockReturnValue({ label: 'Add to playlist', action: 'queue' });
    expect(fileNavigatorHandlers.fileNavigatorSelectionAction(offered, {
      label: 'files', paths: ['a.mp3'],
    }, send)).toEqual({ label: 'Add to playlist', action: 'queue' });
    expect(offered.fileNavigatorSelectionAction).toHaveBeenCalledExactlyOnceWith('files', ['a.mp3']);

    const none = makeRecording();
    (none.fileNavigatorSelectionAction as ReturnType<typeof vi.fn>).mockReturnValue(null);
    expect(fileNavigatorHandlers.fileNavigatorSelectionAction(none, {
      label: 'files', paths: [],
    }, send)).toBeNull();
    expect(none.fileNavigatorSelectionAction).toHaveBeenCalledExactlyOnceWith('files', []);
  });

  // A paste carries the host it came from only when it crossed machines, so the short call is the
  // common case and the six-argument one is the exception — both have to reach the same controller
  // method, or a remote paste would be treated as a local one.
  it('carries the source host through only when the paste crossed machines', () => {
    const local = makeRecording();
    fileNavigatorHandlers.pasteFileNavigatorItems(local, {
      label: 'files-1', sources: ['/a/b.txt'], destinationPath: 'dest', mode: 'copy',
    }, send);
    expect((local.pasteFileNavigatorItems as ReturnType<typeof vi.fn>).mock.calls[0]).toHaveLength(5);

    const remote = makeRecording();
    fileNavigatorHandlers.pasteFileNavigatorItems(remote, {
      label: 'files-1', sources: ['/a/b.txt'], destinationPath: 'dest', mode: 'cut',
      policy: 'overwrite-all', sourceHost: 'devbox',
    }, send);
    expect(remote.pasteFileNavigatorItems).toHaveBeenCalledExactlyOnceWith(
      'files-1', ['/a/b.txt'], 'dest', 'cut', 'overwrite-all', 'devbox',
    );
  });
});
