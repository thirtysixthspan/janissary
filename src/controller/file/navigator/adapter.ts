import * as fileNavigatorRpc from './index.js';
import { fileNavigatorSelectionAction, runFileNavigatorSelectionAction } from './selection.js';
import { fileNavigatorCommit, fileNavigatorNothingToCommit } from './commit.js';
import { resolveTreeSelections } from '../../../file/navigator/selection/request.js';
import type { FileNavigatorDetail } from '../../../tab/file-navigator-view.js';
import type { Managers } from '../../../managers.js';
import { settleInBackground } from '../../../background.js';
import { serveNavigatorDirectory } from '../../../file/navigator/serve-directory.js';
import type { ServeDirectoryRequest } from '../../../protocol/file-navigator.js';
import type { BulkConflictPolicy, PasteMode, FileOpenerResolution, FileSelectionAction, FileNavigatorSelectionRecord } from '../../../protocol.js';

export type FileNavigatorControllerAdapter = {
  fileNavigatorToggle(label: string, path: string): void;
  fileNavigatorCollapseAll(label: string): void;
  fileNavigatorPull(label: string): void;
  fileNavigatorCommit(label: string, message: string, paths: string[]): void;
  fileNavigatorNothingToCommit(label: string): void;
  fileNavigatorSetDetail(label: string, details: FileNavigatorDetail): void;
  fileNavigatorReroot(label: string, relPath?: string): void;
  moveFileNavigatorItem(label: string, fromRelPath: string, toRelPath: string, overwrite?: boolean): ReturnType<typeof fileNavigatorRpc.moveFileNavigatorItem>;
  moveFileNavigatorItems(label: string, sourcePaths: string[], destinationPath: string, policy?: BulkConflictPolicy): ReturnType<typeof fileNavigatorRpc.moveFileNavigatorItems>;
  pasteFileNavigatorItems(label: string, sources: string[], destinationPath: string, mode: PasteMode, policy?: BulkConflictPolicy, sourceHost?: string): ReturnType<typeof fileNavigatorRpc.pasteFileNavigatorItems>;
  deleteFileNavigatorItem(label: string, relPath: string): ReturnType<typeof fileNavigatorRpc.deleteFileNavigatorItem>;
  deleteFileNavigatorItems(label: string, paths: string[]): ReturnType<typeof fileNavigatorRpc.deleteFileNavigatorItems>;
  renameFileNavigatorItem(label: string, relPath: string, newName: string, overwrite?: boolean): ReturnType<typeof fileNavigatorRpc.renameFileNavigatorItem>;
  fileNavigatorSearch(label: string): Promise<string[]>;
  revealFileNavigatorItem(label: string, relPath: string): void;
  fileNavigatorOpeners(label: string, relPath: string, edit: boolean, all?: boolean): FileOpenerResolution;
  fileNavigatorOpen(label: string, relPath: string, command: Parameters<typeof fileNavigatorRpc.fileNavigatorOpen>[3]): ReturnType<typeof fileNavigatorRpc.fileNavigatorOpen>;
  fileNavigatorServeDirectory(params: ServeDirectoryRequest): Promise<void>;
  fileNavigatorCreateFile(label: string, destination: string): ReturnType<typeof fileNavigatorRpc.fileNavigatorCreateFile>;
  fileNavigatorCreateDirectory(label: string, destination: string): ReturnType<typeof fileNavigatorRpc.fileNavigatorCreateDirectory>;
  fileNavigatorSelectionAction(label: string, paths: string[]): FileSelectionAction | null;
  runFileNavigatorSelectionAction(label: string, paths: string[], action: string): void;
  reportFileNavigatorSelection(id: number, navigators: FileNavigatorSelectionRecord[]): void;
  undoFileNavigatorItem(label: string, overwrite?: boolean, skipConflicts?: boolean): ReturnType<typeof fileNavigatorRpc.undoFileNavigatorItem>;
  redoFileNavigatorItem(label: string, overwrite?: boolean, skipConflicts?: boolean): ReturnType<typeof fileNavigatorRpc.redoFileNavigatorItem>;
  setDock(index: number, dock: 'left' | 'right' | null): void;
  openFileNavigatorFor(label: string): void;
  revealInFileNavigator(label: string, requestOrder?: number): void;
  fileNavigatorRevealApplied(label: string, revision: number): void;
  launchShellFor(label: string): void;
  openDiffFor(label: string): void;
};

export function createFileNavigatorControllerAdapter(managers: Managers): FileNavigatorControllerAdapter {
  return {
    fileNavigatorToggle: (label, path) => fileNavigatorRpc.fileNavigatorToggle(managers, label, path),
    fileNavigatorCollapseAll: (label) => fileNavigatorRpc.fileNavigatorCollapseAll(managers, label),
    fileNavigatorPull: (label) => fileNavigatorRpc.fileNavigatorPull(managers, label),
    fileNavigatorCommit: (label, message, paths) => fileNavigatorCommit(managers, label, message, paths),
    fileNavigatorNothingToCommit: (label) => fileNavigatorNothingToCommit(managers, label),
    fileNavigatorSetDetail: (label, details) => fileNavigatorRpc.fileNavigatorSetDetail(managers, label, details),
    fileNavigatorReroot: (label, relPath) => fileNavigatorRpc.fileNavigatorReroot(managers, label, relPath),
    moveFileNavigatorItem: (label, from, to, overwrite) => fileNavigatorRpc.moveFileNavigatorItem(managers, label, from, to, overwrite),
    moveFileNavigatorItems: (label, sources, destination, policy) => fileNavigatorRpc.moveFileNavigatorItems(managers, label, sources, destination, policy),
    pasteFileNavigatorItems: (label, sources, destination, mode, policy, sourceHost) => fileNavigatorRpc.pasteFileNavigatorItems(managers, label, sources, destination, mode, policy, sourceHost),
    deleteFileNavigatorItem: (label, relPath) => fileNavigatorRpc.deleteFileNavigatorItem(managers, label, relPath),
    deleteFileNavigatorItems: (label, paths) => fileNavigatorRpc.deleteFileNavigatorItems(managers, label, paths),
    renameFileNavigatorItem: (label, relPath, newName, overwrite) =>
      fileNavigatorRpc.renameFileNavigatorItem(managers, label, relPath, newName, overwrite),
    fileNavigatorSearch: (label) => fileNavigatorRpc.fileNavigatorSearch(managers, label),
    revealFileNavigatorItem: (label, relPath) => fileNavigatorRpc.revealFileNavigatorItem(managers, label, relPath),
    fileNavigatorOpeners: (label, relPath, edit, all) => fileNavigatorRpc.fileNavigatorOpeners(managers, label, relPath, edit, all),
    fileNavigatorOpen: (label, relPath, command) => fileNavigatorRpc.fileNavigatorOpen(managers, label, relPath, command),
    fileNavigatorServeDirectory: (params) => serveNavigatorDirectory(managers, params),
    fileNavigatorCreateFile: (label, destination) => fileNavigatorRpc.fileNavigatorCreateFile(managers, label, destination),
    fileNavigatorCreateDirectory: (label, destination) => fileNavigatorRpc.fileNavigatorCreateDirectory(managers, label, destination),
    fileNavigatorSelectionAction: (label, paths) => fileNavigatorSelectionAction(managers, label, paths),
    runFileNavigatorSelectionAction: (label, paths, action) => runFileNavigatorSelectionAction(managers, label, paths, action),
    reportFileNavigatorSelection: (id, navigators) => resolveTreeSelections(id, navigators),
    undoFileNavigatorItem: (label, overwrite, skipConflicts) => fileNavigatorRpc.undoFileNavigatorItem(managers, label, overwrite, skipConflicts),
    redoFileNavigatorItem: (label, overwrite, skipConflicts) => fileNavigatorRpc.redoFileNavigatorItem(managers, label, overwrite, skipConflicts),
    setDock: (index, dock) => managers.tab.setDock(index, dock),
    openFileNavigatorFor: (label) => fileNavigatorRpc.openFileNavigatorFor(managers, label),
    revealInFileNavigator: (label, requestOrder) => fileNavigatorRpc.revealInFileNavigator(managers, label, requestOrder),
    fileNavigatorRevealApplied: (label, revision) => fileNavigatorRpc.fileNavigatorRevealApplied(managers, label, revision),
    launchShellFor: (label) => {
      settleInBackground(managers.plugins.openSibling('shell', { label, command: 'shell' }));
    },
    openDiffFor: (label) => {
      settleInBackground(managers.plugins.openSibling('diff', { label, command: 'diff' }));
    },
  };
}
