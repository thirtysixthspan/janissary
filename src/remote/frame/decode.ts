import type { RemoteFrame } from '../protocol-frames.js';
import {
  decodeAcpRun, decodeAcpRunEnd, decodeAcpToolRequest, decodeAcpToolResult, decodeAcpToolStep, decodeAcpTurn,
} from './decode-acp-run.js';
import { malformed, nonEmptyString, optionalNonEmptyString, type DecodeResult } from './decode-shared.js';
import { decodeFilesystemFrame } from './decode-filesystem.js';
import {
  decodeAgentResolve, decodeAgentResolveResult, decodeRunClone, decodeRunCloneResult,
} from './decode-agent.js';
import { decodeSessionStateResult } from './decode-sessions.js';
import { decodeChildClosed, decodeChildCreated, decodeChildState } from './decode-child.js';
import { decodeShellHistory } from './decode-history.js';
import {
  decodeCloneAnswer, decodeCloneOffer, decodeRootRefused,
} from './decode-root.js';
import {
  decodeCaptureRequest, decodeCaptureReply, decodeGateEvent, decodeBusyTransition, decodeKeepAliveState, decodeResumeEvent, decodeResumeAddressed,
} from './decode-detect.js';
import {
  decodeArtifactAck, decodeArtifactChunk, decodeArtifactRequest, decodeSqlReply, decodeSqlRequest, decodeStoreReady,
} from './decode-sql.js';
import {
  decodeAcpOpen, decodeAcpText, decodeAcpAddressed, decodeAcpError, decodeAcpActivity, decodeAcpClosed,
} from './decode-acp.js';
import { decodeModelsCatalog, decodeProvision } from './decode-provision.js';
import {
  decodeAddressedData, decodeAttach, decodeAttachResult, decodeBrowserExited, decodeBrowserStarted, decodeExit, decodeKill, decodeNameInUse,
  decodeResize, decodeSpawn, decodeTranscript, decodeWorkspaceFailed, decodeWorkspaceReady,
} from './decode-lifecycle.js';

// The `default` branch of the switch below. The `never` parameter is the point: the call only
// typechecks while every frame type in the union has a case, so a type added to `RemoteFrame` but
// not to this dispatcher fails the build rather than being refused at runtime as if it were a frame
// from a mismatched remote. The throw is the runtime backstop.
function unhandledRemoteFrame(type: never): never {
  throw new Error(`Unhandled remote frame type: ${String(type)}`);
}

// `type` is already known to be one of the declared frame types — `decodeFrame` checks membership
// before calling — so the switch is exhaustive over the union rather than open over `string`.
export function decodeKnownFrame(type: RemoteFrame['type'], record: Record<string, unknown>): DecodeResult {
  switch (type) {
  case 'attach': { return decodeAttach(record); }
  case 'attach-result': { return decodeAttachResult(record); }
  case 'session-state': { return { type }; }
  case 'session-state-result': { return decodeSessionStateResult(record); }
  case 'child-created': { return decodeChildCreated(record); }
  case 'child-state': { return decodeChildState(record); }
  case 'child-closed': { return decodeChildClosed(record); }
  case 'shutdown': { return { type }; }
  case 'provision': { return decodeProvision(record); }
  case 'models-catalog': { return decodeModelsCatalog(record); }
  case 'clone-answer': { return decodeCloneAnswer(record); }
  case 'clone-offer': { return decodeCloneOffer(record); }
  case 'root-refused': { return decodeRootRefused(record); }
  case 'spawn': { return decodeSpawn(record); }
  case 'input': { return decodeAddressedData(type, record); }
  case 'resize': { return decodeResize(record); }
  case 'kill': { return decodeKill(record); }
  case 'capture-request': { return decodeCaptureRequest(record); }
  case 'capture-reply': { return decodeCaptureReply(record); }
  case 'gate-event': { return decodeGateEvent(record); }
  case 'busy-transition': { return decodeBusyTransition(record); }
  case 'keep-alive-state': { return decodeKeepAliveState(record); }
  case 'resume-event': { return decodeResumeEvent(record); }
  case 'resume-ack':
  case 'resume-cancel': { return decodeResumeAddressed(type, record); }
  case 'workspace-ready': { return decodeWorkspaceReady(record); }
  case 'workspace-failed': { return decodeWorkspaceFailed(record); }
  case 'name-in-use': { return decodeNameInUse(record); }
  case 'output': { return decodeAddressedData(type, record); }
  case 'exit': { return decodeExit(record); }
  case 'browser-exited': { return decodeBrowserExited(record); }
  case 'browser-started': { return decodeBrowserStarted(record); }
  case 'transcript': { return decodeTranscript(record); }
  case 'shell-history': { return decodeShellHistory(record); }
  case 'filesystem-open':
  case 'filesystem-close':
  case 'filesystem-request':
  case 'filesystem-reply':
  case 'filesystem-event': { return decodeFilesystemFrame(type, record); }
  case 'agent-resolve': { return decodeAgentResolve(record); }
  case 'agent-resolve-result': { return decodeAgentResolveResult(record); }
  case 'run-clone': { return decodeRunClone(record); }
  case 'run-clone-result': { return decodeRunCloneResult(record); }
  case 'sql-request': { return decodeSqlRequest(record); }
  case 'sql-reply': { return decodeSqlReply(record); }
  case 'store-ready': { return decodeStoreReady(record); }
  case 'sql-artifact-request': { return decodeArtifactRequest(record); }
  case 'sql-artifact-chunk': { return decodeArtifactChunk(record); }
  case 'sql-artifact-ack': { return decodeArtifactAck(record); }
  case 'acp-open': { return decodeAcpOpen(record); }
  case 'acp-run': { return decodeAcpRun(record); }
  case 'acp-tool-result': { return decodeAcpToolResult(record); }
  case 'mcp-result': {
    const { call, text, isError } = record;
    if (!nonEmptyString(call) || typeof text !== 'string' || typeof isError !== 'boolean') return malformed('mcp-result');
    return { type: 'mcp-result', call, text: Buffer.from(text, 'base64').toString('utf8'), isError };
  }
  case 'acp-turn': { return decodeAcpTurn(record); }
  case 'acp-tool-request': { return decodeAcpToolRequest(record); }
  case 'mcp-call': {
    const { call, tool, args, sourceId, fileTool } = record;
    if (!nonEmptyString(call) || !nonEmptyString(tool) || !nonEmptyString(args)) return malformed('mcp-call');
    if (!optionalNonEmptyString(sourceId) || (fileTool !== undefined && fileTool !== true)) return malformed(type);
    return {
      type: 'mcp-call', call, tool, args: Buffer.from(args, 'base64').toString('utf8'),
      ...(sourceId !== undefined && { sourceId }),
      ...(fileTool === true && { fileTool }),
    };
  }
  case 'mcp-cancel': {
    const { call, received } = record;
    if (!nonEmptyString(call) || (received !== undefined && received !== true)) return malformed(type);
    return { type, call, ...(received === true && { received }) };
  }
  case 'acp-tool-step': { return decodeAcpToolStep(record); }
  case 'acp-run-end': { return decodeAcpRunEnd(record); }
  case 'acp-chunk': { return decodeAcpText(type, record); }
  case 'acp-close':
  case 'acp-cancel':
  case 'acp-ready':
  case 'acp-session-started': { return decodeAcpAddressed(type, record); }
  case 'acp-error': { return decodeAcpError(record); }
  case 'acp-activity': { return decodeAcpActivity(record); }
  case 'acp-closed': { return decodeAcpClosed(record); }
  default: { return unhandledRemoteFrame(type); }
  }
}
