import type { ClientFrame, ServerFrame } from '../protocol-frames.js';

// The admitted frame types as data, keyed by the `ClientFrame` and `ServerFrame` unions in
// `protocol-frames.ts` rather than re-listed as strings —
// the idiom `CAPABILITIES` in `src/plugins/api/index.ts` uses and explains: adding a name to `ClientFrame`
// or `ServerFrame` without an entry here is a compile error, instead of a frame type that encodes,
// ships, and is then silently refused by the receiving end as unknown.
export const CLIENT_FRAME_TYPES: Record<ClientFrame['type'], true> = {
  attach: true, 'session-state': true, shutdown: true,
  provision: true, 'models-catalog': true, 'clone-answer': true, spawn: true, input: true, resize: true, kill: true, 'capture-request': true, 'resume-ack': true,
  'filesystem-open': true, 'filesystem-close': true, 'filesystem-request': true,
  'agent-resolve': true, 'run-clone': true,
  'acp-open': true, 'acp-run': true, 'acp-tool-result': true, 'acp-cancel': true, 'acp-close': true, 'mcp-result': true, 'sql-request': true, 'sql-artifact-request': true, 'sql-artifact-ack': true,
};
export const SERVER_FRAME_TYPES: Record<ServerFrame['type'], true> = {
  'attach-result': true, 'session-state-result': true, 'clone-offer': true, 'root-refused': true,
  'workspace-ready': true, 'workspace-failed': true, 'name-in-use': true, output: true, exit: true, transcript: true,
  'shell-history': true, 'browser-exited': true, 'browser-started': true, 'gate-event': true, 'busy-transition': true, 'keep-alive-state': true, 'capture-reply': true, 'resume-event': true,
  'resume-cancel': true,
  'filesystem-reply': true, 'filesystem-event': true,
  'agent-resolve-result': true, 'run-clone-result': true,
  'acp-ready': true, 'acp-session-started': true, 'acp-chunk': true, 'acp-turn': true, 'acp-tool-request': true, 'acp-tool-step': true,
  'acp-run-end': true,
  'acp-activity': true, 'acp-closed': true, 'acp-error': true, 'mcp-call': true, 'mcp-cancel': true, 'store-ready': true, 'sql-reply': true, 'sql-artifact-chunk': true,
  'child-created': true, 'child-state': true, 'child-closed': true,
};
