import { describe, it, expect, vi } from 'vitest';
import { fileNavigatorHandlers } from './file-navigator.js';
import { monitorHandlers } from './monitor.js';
import { scheduleHandlers } from './schedule.js';
import { sessionHandlers } from './sessions.js';
import type { Controller } from '../controller.js';
import type { SocketSender } from './rpc-handlers.js';

const send: SocketSender = vi.fn();

const makeController = () =>
  ({
    view: vi.fn(() => []),
    stateEvent: vi.fn(() => ({ t: 'state' })),
    managers: {
      tab: {
        activeTab: 0,
        launchDir: '/proj',
        findIndex: vi.fn(() => 2),
        setActiveTab: vi.fn(),
        moveTabToOtherPane: vi.fn(),
      },
      questions: { answer: vi.fn(() => true) },
      schedule: { clearAll: vi.fn() },
    },
    dispatch: vi.fn(),
    answerQuestion: vi.fn(),
    updateQuestionDraft: vi.fn(),
    launchShellFor: vi.fn(),
    openDiffFor: vi.fn(),
    setActiveTab: vi.fn(),
    focusTab: vi.fn(),
    moveTabToOtherPane: vi.fn(),
    closeTab: vi.fn(),
    renameTab: vi.fn(),
    editQueuedCommand: vi.fn(),
    deleteQueuedCommand: vi.fn(),
    moveTab: vi.fn(),
    reorderTab: vi.fn(),
    reorderTabTo: vi.fn(),
    reorderTabToSibling: vi.fn(),
    complete: vi.fn(() => ({ suggestions: [] })),
    resize: vi.fn(),
    ptyInput: vi.fn(),
    ptyResize: vi.fn(),
    ptyKill: vi.fn(),
    runSuggestion: vi.fn(),
    rateSuggestion: vi.fn(),
    closeScheduleLaunch: vi.fn(),
    saveFile: vi.fn(),
    remoteSession: vi.fn(),
    pluginIntent: vi.fn(async () => ({ echoed: true })),
    pluginFailed: vi.fn(),
    fileNavigatorToggle: vi.fn(),
    fileNavigatorCollapseAll: vi.fn(),
    fileNavigatorPull: vi.fn(),
    fileNavigatorCommit: vi.fn(),
    fileNavigatorNothingToCommit: vi.fn(),
    fileNavigatorReroot: vi.fn(),
    moveFileNavigatorItem: vi.fn(),
    deleteFileNavigatorItem: vi.fn(),
    setDock: vi.fn(),
    resetMonitorContext: vi.fn(),
    monitorContextSnapshot: vi.fn(),
    syncEditorBuffer: vi.fn(),
    resyncEditorTab: vi.fn(),
    renameEditorFile: vi.fn(),
    commitEditorFile: vi.fn(),
    undoFileNavigatorItem: vi.fn(() => ({})),
    redoFileNavigatorItem: vi.fn(() => ({})),
    openFileNavigatorFor: vi.fn(),
    revealInFileNavigator: vi.fn(),
    fileNavigatorRevealApplied: vi.fn(),
    moveFileNavigatorItems: vi.fn(() => ({ total: 0, failedPaths: [] })),
    pasteFileNavigatorItems: vi.fn(() => ({ total: 0, failedPaths: [] })),
    deleteFileNavigatorItems: vi.fn(() => ({ total: 0, failedPaths: [] })),
    renameFileNavigatorItem: vi.fn(),
    fileNavigatorSearch: vi.fn(async () => []),
    revealFileNavigatorItem: vi.fn(),
    fileNavigatorOpeners: vi.fn(() => ({ choices: [] })),
    reportFileNavigatorSelection: vi.fn(),
    openTranscriptFileFor: vi.fn(),
    openAcpTranscript: vi.fn(),
    openConnectionRecord: vi.fn(),
    reportLayout: vi.fn(),
    reportBlockedCommand: vi.fn(),
    projectFiles: vi.fn(async () => ({ root: '/proj', paths: [] })),
    projectFilesFallback: vi.fn(() => ({ root: '/proj', paths: [] })),
    editorPersonas: vi.fn(() => []),
    editorSuggest: vi.fn(),
    editorPluginFailed: vi.fn(),
  }) as unknown as Controller;

describe('domain handler maps', () => {
  // One method carries both verbs, so the dispatcher has one arm and the verb rides the params —
  // there is no second decoder and no second controller method saying the same thing.
  it.each(['detach', 'attach'] as const)('routes remoteSession %s to the controller', (action) => {
    const controller = makeController();
    vi.mocked(controller.remoteSession).mockReturnValue(true);
    const result = sessionHandlers.remoteSession(controller, { action, label: 'claude' }, send);
    expect(controller.remoteSession).toHaveBeenCalledWith(action, 'claude');
    expect(result).toBe(true);
  });

  // The control on the other end spins until this answers, so a refusal has to be distinguishable
  // from a success on the wire. An `ack` replied `'ok'` to both, which is what left it spinning.
  it('answers remoteSession with the refusal rather than a blanket ok', () => {
    const controller = makeController();
    vi.mocked(controller.remoteSession).mockReturnValue(false);
    const result = sessionHandlers.remoteSession(
      controller, { action: 'detach', label: 'claude' }, send,
    );
    expect(result).toBe(false);
  });

  it('routes runSuggestion to the controller', () => {
    const controller = makeController();
    const result = monitorHandlers.runSuggestion(controller, { id: 's1' }, send);
    expect(controller.runSuggestion).toHaveBeenCalledWith('s1');
    expect(result).toBeUndefined();
  });

  it('routes rateSuggestion to the controller', () => {
    const controller = makeController();
    const result = monitorHandlers.rateSuggestion(controller, { id: 's1', up: true }, send);
    expect(controller.rateSuggestion).toHaveBeenCalledWith('s1', true);
    expect(result).toBeUndefined();
  });

  it('routes closeScheduleLaunch to the controller with no arguments', () => {
    const controller = makeController();
    const result = scheduleHandlers.closeScheduleLaunch(controller, {}, send);
    expect(controller.closeScheduleLaunch).toHaveBeenCalledWith();
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorToggle to the controller', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.fileNavigatorToggle(
      controller, { label: 'files', path: '/a' }, send,
    );
    expect(controller.fileNavigatorToggle).toHaveBeenCalledWith('files', '/a');
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorCollapseAll to the controller', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.fileNavigatorCollapseAll(controller, { label: 'files' }, send);
    expect(controller.fileNavigatorCollapseAll).toHaveBeenCalledWith('files');
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorPull to the controller', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.fileNavigatorPull(controller, { label: 'files' }, send);
    expect(controller.fileNavigatorPull).toHaveBeenCalledWith('files');
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorCommit with the message and paths it carried', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.fileNavigatorCommit(controller, {
      label: 'files', message: 'commit: a.md', paths: ['a.md'],
    }, send);
    expect(controller.fileNavigatorCommit).toHaveBeenCalledWith('files', 'commit: a.md', ['a.md']);
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorNothingToCommit to the controller', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.fileNavigatorNothingToCommit(
      controller, { label: 'files' }, send,
    );
    expect(controller.fileNavigatorNothingToCommit).toHaveBeenCalledWith('files');
    expect(result).toBeUndefined();
  });

  it('routes fileNavigatorReroot to the controller', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.fileNavigatorReroot(controller, { label: 'files' }, send);
    expect(controller.fileNavigatorReroot).toHaveBeenCalledWith('files', undefined);
    expect(result).toBeUndefined();
  });

  it('routes moveFileNavigatorItem to the controller', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.moveFileNavigatorItem(controller, {
      label: 'files', fromRelPath: 'a', toRelPath: 'b',
    }, send);
    expect(controller.moveFileNavigatorItem).toHaveBeenCalledWith('files', 'a', 'b', undefined);
    expect(result).toBeUndefined();
  });

  it('routes moveFileNavigatorItem with its overwrite flag and returns its result', () => {
    const controller = makeController();
    (controller.moveFileNavigatorItem as ReturnType<typeof vi.fn>).mockReturnValue({ conflictPaths: ['a'] });
    const result = fileNavigatorHandlers.moveFileNavigatorItem(controller, {
      label: 'files', fromRelPath: 'a', toRelPath: 'b', overwrite: true,
    }, send);
    expect(controller.moveFileNavigatorItem).toHaveBeenCalledWith('files', 'a', 'b', true);
    expect(result).toEqual({ conflictPaths: ['a'] });
  });

  it('routes deleteFileNavigatorItem to the controller', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.deleteFileNavigatorItem(
      controller, { label: 'files', relPath: 'a' }, send,
    );
    expect(controller.deleteFileNavigatorItem).toHaveBeenCalledWith('files', 'a');
    expect(result).toBeUndefined();
  });

  it('routes moveFileNavigatorItems and returns its result', () => {
    const controller = makeController();
    (controller.moveFileNavigatorItems as ReturnType<typeof vi.fn>).mockReturnValue({ total: 2, failedPaths: ['b'] });
    const result = fileNavigatorHandlers.moveFileNavigatorItems(controller, {
      label: 'files', sourcePaths: ['a', 'b'], destinationPath: 'dest',
    }, send);
    expect(controller.moveFileNavigatorItems).toHaveBeenCalledWith('files', ['a', 'b'], 'dest', undefined);
    expect(result).toEqual({ total: 2, failedPaths: ['b'] });
  });

  it('routes deleteFileNavigatorItems and returns its result', () => {
    const controller = makeController();
    (controller.deleteFileNavigatorItems as ReturnType<typeof vi.fn>).mockReturnValue({ total: 2, failedPaths: [] });
    const result = fileNavigatorHandlers.deleteFileNavigatorItems(
      controller, { label: 'files', paths: ['a', 'b'] }, send,
    );
    expect(controller.deleteFileNavigatorItems).toHaveBeenCalledWith('files', ['a', 'b']);
    expect(result).toEqual({ total: 2, failedPaths: [] });
  });

  it('routes pasteFileNavigatorItems and returns its result', () => {
    const controller = makeController();
    (controller.pasteFileNavigatorItems as ReturnType<typeof vi.fn>).mockReturnValue({ total: 1, failedPaths: [] });
    const result = fileNavigatorHandlers.pasteFileNavigatorItems(controller, {
      label: 'files', sources: ['/a/b.txt'], destinationPath: 'dest', mode: 'copy',
    }, send);
    expect(controller.pasteFileNavigatorItems).toHaveBeenCalledWith('files', ['/a/b.txt'], 'dest', 'copy', undefined);
    expect(result).toEqual({ total: 1, failedPaths: [] });
  });

  it('routes reportFileNavigatorSelection to the tree-state resolver', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.reportFileNavigatorSelection(
      controller, { id: 7, navigators: [] }, send,
    );
    expect(controller.reportFileNavigatorSelection).toHaveBeenCalledWith(7, []);
    expect(result).toBeUndefined();
  });

  it('routes resetMonitorContext to the controller', () => {
    const controller = makeController();
    const result = monitorHandlers.resetMonitorContext(controller, { name: 'agent-1' }, send);
    expect(controller.resetMonitorContext).toHaveBeenCalledWith('agent-1');
    expect(result).toBeUndefined();
  });

  it('routes monitorContextSnapshot to the controller', () => {
    const controller = makeController();
    const result = monitorHandlers.monitorContextSnapshot(controller, { name: 'agent-1' }, send);
    expect(controller.monitorContextSnapshot).toHaveBeenCalledWith('agent-1');
    expect(result).toBeUndefined();
  });

  it('routes undoFileNavigatorItem and returns its result', () => {
    const controller = makeController();
    (controller.undoFileNavigatorItem as ReturnType<typeof vi.fn>).mockReturnValue({ conflict: { fromRelPath: 'a', toRelPath: 'b' } });
    const result = fileNavigatorHandlers.undoFileNavigatorItem(
      controller, { label: 'files', overwrite: true }, send,
    );
    expect(controller.undoFileNavigatorItem).toHaveBeenCalledWith('files', true, undefined);
    expect(result).toEqual({ conflict: { fromRelPath: 'a', toRelPath: 'b' } });
  });

  it('routes redoFileNavigatorItem and returns its result', () => {
    const controller = makeController();
    (controller.redoFileNavigatorItem as ReturnType<typeof vi.fn>).mockReturnValue({});
    const result = fileNavigatorHandlers.redoFileNavigatorItem(controller, { label: 'files' }, send);
    expect(controller.redoFileNavigatorItem).toHaveBeenCalledWith('files', undefined, undefined);
    expect(result).toEqual({});
  });

  it('routes fileNavigatorSearch to the resolved paths', async () => {
    const controller = makeController();
    (controller.fileNavigatorSearch as ReturnType<typeof vi.fn>).mockResolvedValue(['a.ts', 'b.ts']);
    const result = fileNavigatorHandlers.fileNavigatorSearch(controller, { label: 'files' }, send);
    expect(controller.fileNavigatorSearch).toHaveBeenCalledWith('files');
    await expect(result).resolves.toEqual({ paths: ['a.ts', 'b.ts'] });
  });

  it('replies with an empty paths list for fileNavigatorSearch — never leaving the request pending — when the listing rejects', async () => {
    const controller = makeController();
    (controller.fileNavigatorSearch as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('boom'));
    const result = fileNavigatorHandlers.fileNavigatorSearch(controller, { label: 'files' }, send);
    await expect(result).resolves.toEqual({ paths: [] });
  });

  it('routes revealFileNavigatorItem through the controller façade', () => {
    const controller = makeController();
    const result = fileNavigatorHandlers.revealFileNavigatorItem(
      controller, { label: 'files', relPath: 'src/a.ts' }, send,
    );
    expect(controller.revealFileNavigatorItem).toHaveBeenCalledWith('files', 'src/a.ts');
    expect(result).toBeUndefined();
  });

});
