import { mapMaybe } from '../maybe-promise.js';
import type { Controller } from '../controller.js';
import type { RpcResults } from '../protocol.js';
import type { FileNavigatorMutationResults, FileNavigatorRpcCall } from '../protocol/file-navigator.js';
import type { RpcHandlers } from './rpc-handlers.js';

async function fileNavigatorSearch(
  controller: Controller, label: string,
): Promise<RpcResults['fileNavigatorSearch']> {
  try {
    return { paths: await controller.fileNavigatorSearch(label) };
  } catch {
    return { paths: [] };
  }
}

export const fileNavigatorHandlers = {
  fileNavigatorToggle: (controller, params) =>
    controller.fileNavigatorToggle(params.label, params.path),
  fileNavigatorCollapseAll: (controller, params) =>
    controller.fileNavigatorCollapseAll(params.label),
  fileNavigatorPull: (controller, params) =>
    controller.fileNavigatorPull(params.label),
  fileNavigatorCommit: (controller, params) =>
    controller.fileNavigatorCommit(params.label, params.message, params.paths),
  fileNavigatorNothingToCommit: (controller, params) =>
    controller.fileNavigatorNothingToCommit(params.label),
  fileNavigatorSetDetail: (controller, params) =>
    controller.fileNavigatorSetDetail(params.label, params.details),
  fileNavigatorReroot: (controller, params) =>
    controller.fileNavigatorReroot(params.label, params.path),
  moveFileNavigatorItem: (controller, params) =>
    controller.moveFileNavigatorItem(
      params.label, params.fromRelPath, params.toRelPath, params.overwrite,
    ),
  moveFileNavigatorItems: (controller, params) =>
    controller.moveFileNavigatorItems(
      params.label, params.sourcePaths, params.destinationPath, params.policy,
    ),
  pasteFileNavigatorItems: (controller, params) => {
    if (params.sourceHost === undefined) {
      return controller.pasteFileNavigatorItems(
        params.label, params.sources, params.destinationPath, params.mode, params.policy,
      );
    }
    return controller.pasteFileNavigatorItems(
      params.label, params.sources, params.destinationPath, params.mode, params.policy, params.sourceHost,
    );
  },
  deleteFileNavigatorItem: (controller, params) =>
    controller.deleteFileNavigatorItem(params.label, params.relPath),
  deleteFileNavigatorItems: (controller, params) =>
    controller.deleteFileNavigatorItems(params.label, params.paths),
  renameFileNavigatorItem: (controller, params) =>
    controller.renameFileNavigatorItem(
      params.label, params.relPath, params.newName, params.overwrite,
    ),
  fileNavigatorSearch: (controller, params) =>
    fileNavigatorSearch(controller, params.label),
  revealFileNavigatorItem: (controller, params) =>
    controller.revealFileNavigatorItem(params.label, params.relPath),
  // Fire-and-forget: the answer to a `collect-tree-state` request goes straight to the resolver,
  // which discards it if it isn't the request currently in flight.
  reportFileNavigatorSelection: (controller, params) =>
    controller.reportFileNavigatorSelection(params.id, params.navigators),
  fileNavigatorOpeners: (controller, params) =>
    controller.fileNavigatorOpeners(params.label, params.relPath, params.edit, params.all),
  fileNavigatorOpen: (controller, params) =>
    controller.fileNavigatorOpen(params.label, params.relPath, params.command),
  fileNavigatorServeDirectory: (controller, params) =>
    controller.fileNavigatorServeDirectory(params),
  fileNavigatorCreateFile: (controller, params) =>
    controller.fileNavigatorCreateFile(params.label, params.destination),
  fileNavigatorCreateDirectory: (controller, params) =>
    mapMaybe(controller.fileNavigatorCreateDirectory(params.label, params.destination), (created) => created ?? null),
  fileNavigatorSelectionAction: (controller, params) =>
    controller.fileNavigatorSelectionAction(params.label, params.paths),
  // Fire-and-forget: what the action produces is the plugin's own tab, not a reply.
  runFileNavigatorSelectionAction: (controller, params) =>
    controller.runFileNavigatorSelectionAction(params.label, params.paths, params.action),
  undoFileNavigatorItem: (controller, params) =>
    controller.undoFileNavigatorItem(params.label, params.overwrite, params.skipConflicts),
  redoFileNavigatorItem: (controller, params) =>
    controller.redoFileNavigatorItem(params.label, params.overwrite, params.skipConflicts),
  openFileNavigatorFor: (controller, params) =>
    controller.openFileNavigatorFor(params.label),
  revealInFileNavigator: (controller, params) =>
    controller.revealInFileNavigator(params.label, params.requestOrder),
  fileNavigatorRevealApplied: (controller, params) =>
    controller.fileNavigatorRevealApplied(params.label, params.revision),
} satisfies RpcHandlers<
  FileNavigatorRpcCall, RpcResults & FileNavigatorMutationResults
>;
