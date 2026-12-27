import type { CoreRpcCall } from '../protocol/core-rpc.js';
import { isStringArray } from '../value-guards.js';
import {
  isFiniteNumber, isInteger, isOneOf, isRecord, isString, noParams, type ParamsDecoder,
} from './guards.js';

const DIRECTIONS = [-1, 1];
const DOCKS = ['left', 'right', null];

// `AcpRef` is a discriminated union of two arms, so the scope decides which fields are read.
function isAcpRef(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (value.scope === 'tab') return isString(value.label) && isString(value.role) && value.role.trim().length > 0;
  return value.scope === 'monitor' && isString(value.name);
}

// One shape shared by a batch answer and a draft update: a flat record keyed by caller question id,
// where a pick stays a list and every other kind is a string. `isRecord` rules out arrays and null.
function isAnswerRecord(value: unknown): boolean {
  return isRecord(value) && Object.values(value).every((answer) => isString(answer) || isStringArray(answer));
}

// Keyed by the union so a method added to `CoreRpcCall` without a decoder fails the build, the same
// way `CLIENT_FRAME_TYPES` and `CAPABILITIES` are keyed by theirs.
export const CORE_PARAMS: Record<CoreRpcCall['method'], ParamsDecoder> = {
  init: noParams,
  command: (p) => isString(p.text) && (p.tab === undefined || isString(p.tab)),
  setActiveTab: (p) => isInteger(p.index),
  focusTab: (p) => isString(p.label),
  closeTab: (p) => isString(p.label) && (p.terminalExited === undefined || isString(p.terminalExited)),
  renameTab: (p) => isInteger(p.index) && isString(p.title),
  editQueuedCommand: (p) => isInteger(p.index) && isString(p.text) && (p.tab === undefined || isString(p.tab)),
  deleteQueuedCommand: (p) => isInteger(p.index) && (p.tab === undefined || isString(p.tab)),
  moveTab: (p) => isOneOf(p.dir, DIRECTIONS),
  moveTabToOtherPane: (p) => isInteger(p.index),
  reorderTab: (p) => isOneOf(p.dir, DIRECTIONS),
  reorderTabTo: (p) => (isInteger(p.from) && isInteger(p.to) && p.parentIdentity === undefined && p.sourceIdentity === undefined && p.destinationIdentity === undefined)
    || (isString(p.parentIdentity) && isString(p.sourceIdentity) && isString(p.destinationIdentity) && p.from === undefined && p.to === undefined),
  resetAcp: (p) => isString(p.tab),
  closeHarnessLaunch: noParams,
  answerQuestion: (p) => isString(p.tab) && isString(p.id)
    && (p.answer === null || isString(p.answer) || isStringArray(p.answer) || isAnswerRecord(p.answer)),
  updateQuestionDraft: (p) => isString(p.tab) && isString(p.id) && isInteger(p.step) && isAnswerRecord(p.answers),
  complete: (p) => isString(p.text) && isInteger(p.cursor),
  resize: (p) => isInteger(p.cols) && isInteger(p.rows),
  ptyInput: (p) => isString(p.id) && isString(p.data) && (p.tab === undefined || isString(p.tab)),
  ptyResize: (p) => isString(p.id) && isInteger(p.cols) && isInteger(p.rows) && (p.tab === undefined || isString(p.tab)),
  ptyResync: (p) => isString(p.id),
  pluginTerminalAttach: (p) => isString(p.id) && isString(p.tab),
  ptyKill: (p) => isString(p.id),
  reportLayout: (p) => isFiniteNumber(p.sidebarLeft) && isFiniteNumber(p.sidebarRight)
    && isFiniteNumber(p.tabAreaPct) && isFiniteNumber(p.splitPct),
  reportBlockedCommand: (p) => isString(p.text) && isString(p.tab),
  // Checked as plain strings here and as hex colors at the point of use: this decoder's job is
  // shape, and refusing to admit a color would answer a formatting mistake the same way it answers a
  // malformed frame. `palette` is shape-checked as an optional array of 16 strings here and refused
  // for its hex values by `isTerminalColors`, the one place that decides what a valid color is.
  reportTerminalColors: (p) => isString(p.id) && isString(p.fg) && isString(p.bg)
    && (p.palette === undefined || (Array.isArray(p.palette) && p.palette.length === 16 && p.palette.every((color) => isString(color)))),
  setDock: (p) => isInteger(p.index) && isOneOf(p.dock, DOCKS),
  launchShellFor: (p) => isString(p.label),
  openDiffFor: (p) => isString(p.label),
  openTranscriptFileFor: (p) => isString(p.label),
  openRecordingFor: (p) => isString(p.label),
  openMemoryFor: (p) => isString(p.label),
  openAcpTranscript: (p) => isAcpRef(p.acpRef),
  // Exactly one target, and a tab-scoped reference must name the popup-owning tab itself. Monitor
  // scope is snapshot-only and never reaches the record opener.
  openConnectionRecord: (p) => isString(p.tab) && (
    (isString(p.recordId) && p.acpRef === undefined)
    || (p.recordId === undefined && isRecord(p.acpRef) && p.acpRef.scope === 'tab'
      && isString(p.acpRef.label) && isString(p.acpRef.role) && p.acpRef.role.trim().length > 0
      && p.acpRef.label === p.tab)
  ),
  projectFiles: noParams,
  revealNotifications: noParams,
};
