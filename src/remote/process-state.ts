import type { ClientFrame, RemoteProcessState } from './protocol-frames.js';

type SpawnFrame = Extract<ClientFrame, { type: 'spawn' }>;

// A spawn frame described the way `RemoteProcessState` describes a live process. Both ends build
// their process list from this — the session record the far side writes down, and the answer an
// attaching local side gets back — so what is stored and what is replayed are the same description
// of the same thing. A field the frame left out stays out rather than being written as undefined.
export function spawnFrameState(frame: SpawnFrame, store?: string): RemoteProcessState {
  return {
    id: frame.id,
    program: frame.program,
    mode: frame.mode,
    ...(frame.harness !== undefined && { harness: frame.harness }),
    ...(frame.model !== undefined && { model: frame.model }),
    ...(frame.effort !== undefined && { effort: frame.effort }),
    ...(frame.autoApprove !== undefined && { autoApprove: frame.autoApprove }),
    ...(frame.autoResume !== undefined && { autoResume: frame.autoResume }),
    ...(frame.keepAlive !== undefined && { keepAlive: frame.keepAlive }),
    ...(frame.browser !== undefined && { browser: frame.browser }),
    ...(frame.mcp !== undefined && { mcp: frame.mcp }),
    ...(frame.mcpScope !== undefined && { mcpScope: frame.mcpScope }),
    ...(frame.memory !== undefined && { memory: frame.memory }),
    ...(store !== undefined && { store }),
    ...(frame.agentName !== undefined && { agentName: frame.agentName }),
    ...(frame.shell !== undefined && { shell: frame.shell }),
    ...(frame.offline !== undefined && { offline: frame.offline }),
    ...(frame.cwd !== undefined && { cwd: frame.cwd }),
  };
}

export function normalizeSpawnFrame(frame: SpawnFrame): SpawnFrame {
  if (frame.offline !== true) return frame;
  const normalized: SpawnFrame = { ...frame, mcp: false };
  delete normalized.memory;
  return normalized;
}
