import type { FileNavigatorRpcCall } from '../protocol/file-navigator.js';
import { isStringArray } from '../value-guards.js';
import {
  isInteger, isOneOf, isRecord, isString, optionalBoolean, optionalOneOf,
  optionalString, type ParamsDecoder,
} from './guards.js';

const POLICIES = ['overwrite-all', 'skip-conflicts'];
const DETAILS = ['name', 'size', 'modified', 'permissions'];
const OPENER_COMMANDS = ['open', 'edit', 'edit text', 'open external'];
const PASTE_MODES = ['copy', 'cut'];

// One navigator's reported selection: the tab label it belongs to, its selected tree-relative
// paths, and the optional cursor/anchor rows.
function isSelectionRecord(value: unknown): boolean {
  return isRecord(value)
    && isString(value.label)
    && isStringArray(value.selected)
    && optionalString(value.cursor)
    && optionalString(value.anchor);
}

// Keyed by the union so a method added to `FileNavigatorRpcCall` without a decoder fails the build.
export const FILE_NAVIGATOR_PARAMS: Record<FileNavigatorRpcCall['method'], ParamsDecoder> = {
  fileNavigatorToggle: (p) => isInteger(p.index) && isString(p.path),
  fileNavigatorCollapseAll: (p) => isInteger(p.index),
  fileNavigatorPull: (p) => isString(p.label),
  fileNavigatorCommit: (p) => isString(p.label) && isString(p.message) && isStringArray(p.paths),
  fileNavigatorNothingToCommit: (p) => isString(p.label),
  fileNavigatorSetDetail: (p) => isInteger(p.index) && isOneOf(p.details, DETAILS),
  fileNavigatorReroot: (p) => isInteger(p.index) && optionalString(p.path),
  moveFileNavigatorItem: (p) => isString(p.label) && isString(p.fromRelPath) && isString(p.toRelPath)
    && optionalBoolean(p.overwrite),
  moveFileNavigatorItems: (p) => isString(p.label) && isStringArray(p.sourcePaths)
    && isString(p.destinationPath) && optionalOneOf(p.policy, POLICIES),
  pasteFileNavigatorItems: (p) => isString(p.label) && isStringArray(p.sources)
    && isString(p.destinationPath) && isOneOf(p.mode, PASTE_MODES)
    && optionalOneOf(p.policy, POLICIES) && optionalString(p.sourceHost),
  deleteFileNavigatorItem: (p) => isString(p.label) && isString(p.relPath),
  deleteFileNavigatorItems: (p) => isString(p.label) && isStringArray(p.paths),
  renameFileNavigatorItem: (p) => isString(p.label) && isString(p.relPath) && isString(p.newName)
    && optionalBoolean(p.overwrite),
  fileNavigatorSearch: (p) => isInteger(p.index),
  revealFileNavigatorItem: (p) => isInteger(p.index) && isString(p.relPath),
  fileNavigatorOpeners: (p) => isInteger(p.index) && isString(p.relPath)
    && typeof p.edit === 'boolean' && optionalBoolean(p.all),
  fileNavigatorOpen: (p) => isInteger(p.index) && isString(p.relPath) && isOneOf(p.command, OPENER_COMMANDS),
  fileNavigatorServeDirectory: (p) => isString(p.label) && isString(p.root) && isString(p.relPath) && optionalString(p.address),
  fileNavigatorCreateFile: (p) => isString(p.label) && isString(p.destination),
  fileNavigatorCreateDirectory: (p) => isString(p.label) && isString(p.destination),
  fileNavigatorSelectionAction: (p) => isInteger(p.index) && isStringArray(p.paths),
  runFileNavigatorSelectionAction: (p) => isInteger(p.index) && isStringArray(p.paths) && isString(p.action),
  reportFileNavigatorSelection: (p) => isInteger(p.id)
    && Array.isArray(p.navigators) && p.navigators.every((record) => isSelectionRecord(record)),
  undoFileNavigatorItem: (p) => isString(p.label) && optionalBoolean(p.overwrite) && optionalBoolean(p.skipConflicts),
  redoFileNavigatorItem: (p) => isString(p.label) && optionalBoolean(p.overwrite) && optionalBoolean(p.skipConflicts),
  openFileNavigatorFor: (p) => isString(p.label),
  revealInFileNavigator: (p) => isString(p.label)
    && (p.requestOrder === undefined || isInteger(p.requestOrder)),
  fileNavigatorRevealApplied: (p) => isString(p.label) && isInteger(p.revision),
};
