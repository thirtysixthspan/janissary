import type { ClientFrame } from './protocol-frames.js';
import type { FarSideMcp } from './serve-mcp.js';

type SpawnFrame = Extract<ClientFrame, { type: 'spawn' }>;

// An adopt resends the id of a process the far side already runs, carrying the credential that
// process still holds. Register that value again so a detached harness keeps its MCP access.
export function restoreAdoptedScope(mcp: FarSideMcp | undefined, frame: SpawnFrame): undefined {
  mcp?.restoreScope(frame.id, frame.mcpScope);
}
