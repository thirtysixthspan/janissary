import { describe, it, expect, vi } from 'vitest';
import { FILE_NAVIGATOR_HANDLERS } from './file-navigator.js';
import type { Controller } from '../controller.js';
import type { SocketSender } from './rpc-handlers.js';

// @ts-expect-error A scalar move handler must not return an unrelated rename conflict shape.
const wrongMoveReply: (typeof FILE_NAVIGATOR_HANDLERS)['moveFileNavigatorItem'] = () => ({ conflict: true });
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

describe('FILE_NAVIGATOR_HANDLERS', () => {
  it('routes reportFileNavigatorSelection through the controller façade', () => {
    const controller = makeController();
    const navigators = [{ label: 'navigator', cursor: 'src/a.ts', anchor: 'src', selected: ['src', 'src/a.ts'] }];

    const result = FILE_NAVIGATOR_HANDLERS.reportFileNavigatorSelection(
      controller, { id: 4, navigators }, send,
    );

    expect(controller.reportFileNavigatorSelection).toHaveBeenCalledWith(4, navigators);
    expect(result).toBeUndefined();
  });

  it('routes renameFileNavigatorItem through the controller façade and returns the result', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.renameFileNavigatorItem(controller, {
      label: 'files', relPath: 'src/a.ts', newName: 'b.ts',
    }, send);
    expect(controller.renameFileNavigatorItem).toHaveBeenCalledWith('files', 'src/a.ts', 'b.ts', undefined);
    expect(result).toBeUndefined();
  });

  it('routes pasteFileNavigatorItems through the deferred rpc-reply path with the batch result', () => {
    const controller = makeController();
    (controller.pasteFileNavigatorItems as ReturnType<typeof vi.fn>).mockReturnValue({ total: 1, failedPaths: [] });
    const result = FILE_NAVIGATOR_HANDLERS.pasteFileNavigatorItems(controller, {
      label: 'files', sources: ['/a/b.txt'], destinationPath: 'dest', mode: 'copy',
    }, send);
    expect(controller.pasteFileNavigatorItems).toHaveBeenCalledWith('files', ['/a/b.txt'], 'dest', 'copy', undefined);
    expect(result).toEqual({ total: 1, failedPaths: [] });
  });

  it('routes fileNavigatorOpeners through the controller façade and replies with its result', () => {
    const controller = makeController();
    (controller.fileNavigatorOpeners as ReturnType<typeof vi.fn>).mockReturnValue({ command: 'edit', choices: [] });
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorOpeners(controller, {
      label: 'files', relPath: 'src/a.ts', edit: true,
    }, send);
    expect(controller.fileNavigatorOpeners).toHaveBeenCalledWith('files', 'src/a.ts', true, undefined);
    expect(result).toEqual({ command: 'edit', choices: [] });
  });

  it('routes openFileNavigatorFor to the controller', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.openFileNavigatorFor(controller, { label: 'janus' }, send);
    expect(controller.openFileNavigatorFor).toHaveBeenCalledWith('janus');
    expect(result).toBeUndefined();
  });

  it('routes revealInFileNavigator to the controller', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.revealInFileNavigator(
      controller, { label: 'editor', requestOrder: 9 }, send,
    );
    expect(controller.revealInFileNavigator).toHaveBeenCalledWith('editor', 9);
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorRevealApplied to the controller', () => {
    const controller = makeController();
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorRevealApplied(
      controller, { label: 'files', revision: 4 }, send,
    );
    expect(controller.fileNavigatorRevealApplied).toHaveBeenCalledWith('files', 4);
    expect(result).toBeUndefined();
  });
});

// A controller whose every method is a recorder, so a case can be checked for the call it makes
// without stubbing a result the case is not about. Kept separate from the stub above, which exists
// to give four particular methods a return value.
function makeRecording() {
  const record = vi.fn();
  const controller = {
    managers: {},
    fileNavigatorSetDetail: record,
    fileNavigatorOpen: record,
    fileNavigatorCreateFile: record,
    fileNavigatorCreateDirectory: record,
    fileNavigatorSelectionAction: record,
    runFileNavigatorSelectionAction: record,
    pasteFileNavigatorItems: record,
  } as unknown as Controller;
  return { controller, record };
}

describe('FILE_NAVIGATOR_HANDLERS cases with no answer', () => {
  it('routes fileNavigatorSetDetail and acknowledges', () => {
    const { controller, record } = makeRecording();
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorSetDetail(
      controller, { label: 'files', details: 'modified' }, send,
    );
    expect(record).toHaveBeenCalledExactlyOnceWith('files', 'modified');
    expect(result).toBeUndefined();
  });

  it('routes runFileNavigatorSelectionAction and acknowledges', () => {
    // Fire-and-forget: what the action produces is the plugin's own tab, not a reply.
    const { controller, record } = makeRecording();
    const result = FILE_NAVIGATOR_HANDLERS.runFileNavigatorSelectionAction(
      controller, { label: 'files', paths: ['a.mp3'], action: 'queue' }, send,
    );
    expect(record).toHaveBeenCalledExactlyOnceWith('files', ['a.mp3'], 'queue');
    expect(result).toBeUndefined();
  });
});

describe('FILE_NAVIGATOR_HANDLERS cases that reply', () => {
  it('replies with the opener resolution fileNavigatorOpen produced', () => {
    const { controller, record } = makeRecording();
    record.mockReturnValue('files-1:3');
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorOpen(controller, {
      label: 'files', relPath: 'src/a.ts', command: 'edit',
    }, send);
    expect(record).toHaveBeenCalledExactlyOnceWith('files', 'src/a.ts', 'edit');
    expect(result).toBe('files-1:3');
  });

  it('replies with the path fileNavigatorCreateFile produced', () => {
    const { controller, record } = makeRecording();
    record.mockReturnValue('src/new.ts');
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorCreateFile(controller, {
      label: 'files-1', destination: 'src/new.ts',
    }, send);
    expect(record).toHaveBeenCalledExactlyOnceWith('files-1', 'src/new.ts');
    expect(result).toBe('src/new.ts');
  });

  it('replies with the path fileNavigatorCreateDirectory produced', () => {
    const { controller, record } = makeRecording();
    record.mockReturnValue('src/new');
    const result = FILE_NAVIGATOR_HANDLERS.fileNavigatorCreateDirectory(controller, {
      label: 'files-1', destination: 'src/new',
    }, send);
    expect(record).toHaveBeenCalledExactlyOnceWith('files-1', 'src/new');
    expect(result).toBe('src/new');
  });

  it('replies with the selection action, or with null when none applies', () => {
    const offered = makeRecording();
    offered.record.mockReturnValue({ label: 'Add to playlist', action: 'queue' });
    expect(FILE_NAVIGATOR_HANDLERS.fileNavigatorSelectionAction(offered.controller, {
      label: 'files', paths: ['a.mp3'],
    }, send)).toEqual({ label: 'Add to playlist', action: 'queue' });
    expect(offered.record).toHaveBeenCalledExactlyOnceWith('files', ['a.mp3']);

    const none = makeRecording();
    none.record.mockReturnValue(null);
    expect(FILE_NAVIGATOR_HANDLERS.fileNavigatorSelectionAction(none.controller, {
      label: 'files', paths: [],
    }, send)).toBeNull();
  });

  // A paste carries the host it came from only when it crossed machines, so the short call is the
  // common case and the six-argument one is the exception — both have to reach the same controller
  // method, or a remote paste would be treated as a local one.
  it('carries the source host through only when the paste crossed machines', () => {
    const local = makeRecording();
    FILE_NAVIGATOR_HANDLERS.pasteFileNavigatorItems(local.controller, {
      label: 'files-1', sources: ['/a/b.txt'], destinationPath: 'dest', mode: 'copy',
    }, send);
    expect(local.record.mock.calls[0]).toHaveLength(5);

    const remote = makeRecording();
    FILE_NAVIGATOR_HANDLERS.pasteFileNavigatorItems(remote.controller, {
      label: 'files-1', sources: ['/a/b.txt'], destinationPath: 'dest', mode: 'cut',
      policy: 'overwrite-all', sourceHost: 'devbox',
    }, send);
    expect(remote.record).toHaveBeenCalledExactlyOnceWith(
      'files-1', ['/a/b.txt'], 'dest', 'cut', 'overwrite-all', 'devbox',
    );
  });
});
