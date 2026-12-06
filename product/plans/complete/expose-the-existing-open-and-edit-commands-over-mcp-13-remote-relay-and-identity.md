# Relay open and edit calls with verified remote launch identity

**Complexity: 5/10** — ~90 added lines across 6 files with 5 requirements and 10 scenarios (p=5.57).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-8-remote-per-launch-bearers.md`, `expose-the-existing-open-and-edit-commands-over-mcp-11-register-tools-and-local-execution.md`.

## Goal

Make the remote endpoint advertise and relay the two new tools under the same bearer check as the local endpoint, carrying the verified launching harness's identity in the existing `mcp-call` frame so the local side can authorize the target. Replay of an in-flight call still attaches to the same execution, and the wire moves one version past 50 so an older peer cannot drop the new fields silently.

## Requirements

1. The far-side handler dispatches `open` and `edit` through the shared executor and relays them over the session; the remote endpoint advertises the same registry as the local one.
2. A relayed call carries the verified launch identity on its `mcp-call` frame, and the local relay resolves the calling harness from that identity, not from a caller-supplied label.
3. Both ends validate the call: the far side uses its tool definition, and the local side rechecks arguments and identity before execution. A shared bearer cannot reach a file tool on either endpoint.
4. Replay of an in-flight call still attaches to the existing execution and never starts a second panel or tab; a settled call replays its stored result.
5. The remote protocol version becomes 52, after version 51 added launch identity and file-tool kind to `mcp-call` and version 52 added the harness's scoped MCP credential on the spawn frame and process state; a version-51 peer is refused at the handshake, so neither added field can be dropped by a mixed deployment.

## Design decisions

- Add the identity and tool-kind data as optional fields on the existing `mcp-call` union member in `src/remote/protocol-frames.ts:318`, editing that line in place rather than adding lines: the file has exactly 200 counted code lines and must not cross the `max-lines` limit. Extend the decoder at `src/remote/frame/decode.ts:96` to accept them only in the advertised shapes.
- Keep the correlation id, `mcp-result`, `mcp-cancel`, grace window and `reconcile` logic in `src/remote/mcp-relay.ts:23` unchanged. Put the new identity resolution in a sibling module so the relay stays under the file-size limit.
- Carry identity from `createFarSideExecutor` at `src/remote/serve-mcp-executor.ts:9` into `FarSideMcp.relay` at `src/remote/serve-mcp.ts:154`, using the per-launch scoped token map from `expose-the-existing-open-and-edit-commands-over-mcp-8-remote-per-launch-bearers.md` to find the launch that made the call. This replaces the no-file-handler placeholder from `expose-the-existing-open-and-edit-commands-over-mcp-11-register-tools-and-local-execution.md` with a real relaying handler; `createToolDispatch` then answers `open` and `edit` through the same lookup as the local endpoint.
- Pass the identity into the local executor through the same context seam used locally in `expose-the-existing-open-and-edit-commands-over-mcp-11-register-tools-and-local-execution.md`; do not add a second identity field to `ToolResult`.
- Bump `REMOTE_PROTOCOL_VERSION` at `src/remote/protocol.ts:293` from 50 to 51 for launch identity and file-tool kind on `mcp-call`, then to 52 for the harness's scoped MCP credential on the spawn frame and process state. The existing check at line 386 already refuses a version-51 peer, so no new handshake path is needed. Update the protocol-version note in `product/specs/remote-server.md` in the specs subplan.

## Preserved behavior

1. Replay of an in-flight remote MCP question still attaches to the existing question; a resend never creates a second panel. Keep `attaches a re-sent call to the in-flight question instead of registering a second` in `src/remote/mcp-relay.test.ts` passing.

## Assumptions

1. `src/remote/protocol-frames.ts:318` declares `{ type: 'mcp-call'; call: string; tool: string; args: string }`, and line 200 is the file's counted code-line ceiling.
2. `src/remote/frame/decode.ts:96` decodes `mcp-call` from `call`, `tool` and `args` only.
3. `src/remote/mcp-relay.ts:23` defines `createMcpRelay`, whose `handle` at line 33 replays a settled result and ignores a duplicate pending call.
4. `src/remote/serve-mcp.ts:154` defines `relay`, which builds a `mcp-call` frame from the tool and arguments.
5. `src/remote/protocol.ts:287` defines `export const REMOTE_PROTOCOL_VERSION = 50;` and line 380 rejects a different version.

## Existing functionality

1. `src/remote/mcp-relay.ts:23` `createMcpRelay` — correlation, replay, cancellation and reconciliation.
2. `src/remote/serve-mcp.ts:154` `relay` — the far-side frame builder.
3. `src/remote/serve-mcp-executor.ts:9` `createFarSideExecutor` — the shared dispatch entry on the far side.
4. `src/remote/frame/decode.ts:96` — the `mcp-call` decoder.
5. `src/mcp/handler.ts:14` `createHandler` — the endpoint that registers every `TOOLS` definition.

## Implementation steps

1. Extend the `mcp-call` frame type in `src/remote/protocol-frames.ts` in place with optional launch identity, and update `src/remote/frame/decode.ts` to decode it strictly. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Build the sibling identity resolver and have `FarSideMcp.relay` in `src/remote/serve-mcp.ts` include the matched launch identity from the verified scoped token. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Have `createMcpRelay` in `src/remote/mcp-relay.ts` validate the identity and arguments before execution, returning the standard tool error for a mismatch and keeping replay and cancellation behavior intact. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Bump `REMOTE_PROTOCOL_VERSION` to 51 at `src/remote/protocol.ts:287` and add tests in `src/remote/protocol.test.ts`, `src/remote/mcp-relay.test.ts` and `src/remote/serve-mcp.test.ts` for identity, replay, malformed frames, shared-bearer refusal and version mismatch. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None. Identity travels in protocol frames and yields MCP tool text; no rendered surface changes.

## Tests

- `src/remote/mcp-relay.test.ts` — keep `attaches a re-sent call to the in-flight question instead of registering a second` passing and add relayed `open`/`edit` identity, malformed arguments and cancellation. Covers requirements 2–4.
- `src/remote/protocol.test.ts` — the new optional fields decode when present, are rejected when malformed, and version 50 handshakes fail. Covers requirements 2 and 5.
- `src/remote/serve-mcp.test.ts` and `src/mcp/executor.test.ts` — both tools are dispatched on the far side and the frame carries the matched launch identity; the shared-dispatch handler test stays green for every registered name. Covers requirements 1–2.
- `src/mcp/handler.test.ts` — a shared bearer cannot reach a file tool through the far-side handler. Covers requirement 3.

## Out of scope

- Moving the file body into the local cache; the next subplan owns it.
- Closing-harness write-back, owned by `expose-the-existing-open-and-edit-commands-over-mcp-4-remote-writeback-and-lifecycle.md`.
- A new transport or a second correlation scheme.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project connect a remote harness on protocol 52 and call `open` with its scoped bearer: the call reaches the local side with that launch's identity. Re-send the same call id while it is in flight and confirm no second tab or panel. Connect a peer still on version 51 and confirm the handshake refuses it with the existing version-mismatch message.
