# Relay roles reads to the local Janissary from the far-side endpoint

**Complexity: 4/10** — ~52 added lines across 3 files, 5 requirements, 6 scenarios (p=5.03)

Source plan: `./product/plans/complete/add-roles-as-mcp-resoource.md`. Depends on: `add-roles-as-mcp-resoource-4-per-role-resource-template.md`.

## Goal

Serve `roles://catalog` and `roles://catalog/{role}` on a remote harness's far-side endpoint with the same metadata, shapes and errors as the local endpoint, by relaying every far-side read to the local Janissary over the existing `mcp-call`/`mcp-result` frames under a reserved relay name that is never advertised as a tool. The far host's own `roles.json` files are never read. Link-loss behavior comes from the existing relay machinery: a read is held through the grace window, re-sent when the link returns, and fails with `Janissary is not connected.` when the window expires, while listings fall back to the last successfully relayed listing as `add-roles-as-mcp-resoource-4-per-role-resource-template.md` defines.

## Requirements

1. A remote harness's far-side endpoint serves both roles resources with the same registration and metadata as the local endpoint, because `FarSideMcp` passes a relayed roles source as `createHandler`'s fifth argument, and every far-side read and list goes through that source's relayed `read`; the far host's own roles files are never read (source requirement 15).
2. A far-side read relays the whole listing under the reserved name `roles` with empty-object arguments and no `sourceId` or file-tool marking, then the shared template logic filters it for a per-role URI locally, so a far-side catalog read returns the same text the local endpoint returns at that moment (filtered by the local catalog) and a far-side unknown role gets the same `-32602` resource-not-found error (source requirements 16 and 6).
3. The local relay answers a `roles` call itself in `createMcpRelay.handle`, after the settled-cache and pending checks and before `decodeRelayCall`, by resolving `readRolesListing(managers)`, storing the answer in the settled map and sending it with `answer`, so a re-sent `roles` call is answered from the settled cache with its first answer and registers no question (source requirements 15 and 17, replay half).
4. A far-side roles read follows the relay's link-loss rules for a `question` call: while the link is down it is held for the rest of the 60-second grace window that started when the link dropped, re-sent with its original call id and answered if the link returns inside the window, failed with an MCP `-32603` error whose message is `Janissary is not connected.` if the window ends first, and failed at once with the same message when made after the window (source requirement 17).
5. The relayed source keeps the text of its last successful `read` and returns it from `lastKnown`, leaving the kept text unchanged through failures, so the far-side template listing's last-known fallback (`add-roles-as-mcp-resoource-4-per-role-resource-template.md`) lists the last roles listing that endpoint relayed successfully by read or list, or no per-role entries before any success; reads never serve the kept text (source requirement 17a, far-side supply).

## Design decisions

- Export `ROLES_RELAY` (`roles`) from `src/mcp/roles-resource.ts` beside `RolesSource`, and add `relayedRolesSource(relay)` there. Its `read` calls the given `ToolExecutor` as `relay(ROLES_RELAY, {}, signal, undefined)`: on a non-error result it stores the result text as the last known text and resolves it; on an error result it rejects with an `Error` carrying the result text and leaves the kept text as it was. Its `lastKnown` returns the kept text or `undefined` before any success. It needs only the `ToolExecutor` type from `src/mcp/tools.ts`, so it sits in the roles module rather than in `src/remote/`.
- In `FarSideMcp`'s constructor, pass `relayedRolesSource(this.relay)` as `createHandler`'s fifth argument at `src/remote/serve-mcp.ts:68`, so both endpoints register through the same code and cannot differ in shape, metadata or errors, and the kept text lives exactly as long as that endpoint. The source bypasses `createFarSideExecutor`, so a roles relay never marks a far process as waiting on a question.
- In `FarSideMcp.relay`, send `{}` as the frame's `args` when the tool is `ROLES_RELAY` instead of the `questionArguments` rewrite applied to every other non-file tool at `src/remote/serve-mcp.ts:197`. The identity argument is `undefined` from the relayed source, so the frame carries no `sourceId` and no `fileTool`, and the existing file-tool bearer check in `relay` does not engage because `roles` is neither `open` nor `edit`. The grace machinery is untouched: pending calls are held, re-sent with their original frame on `linkChanged`, and expired with `Janissary is not connected.` [Assumption 2].
- In `createMcpRelay.handle` at `src/remote/mcp-relay.ts:20`, after the settled and pending checks at lines 21 to 23 and before `decodeRelayCall` at line 24 (which would refuse `roles` as an unknown tool [Assumption 3]), answer a `ROLES_RELAY` frame synchronously: try `readRolesListing(managers)` for a success result, catch any throw into an error result carrying its message, store the result in `settled` under the frame's call id, and send it with the existing `answer` helper exactly as `settle` does for an executed call. A duplicate `roles` frame arriving while the first is answered hits the settled check first and replays the stored answer; the far side's `received` acknowledgement clears it through the existing `cancel` path. Import `readRolesListing` from `../commands/roles.js` and `ROLES_RELAY` from `../mcp/roles-resource.js`.
- The existing MCP-enabled gate is unchanged and still runs first: `entry-factory.ts` answers an `mcp-call` from a session with no MCP-enabled harness with `MCP is not enabled for this remote session.` before the relay sees it [Assumption 4], which the far reader turns into a `-32603` with that message. A far endpoint exists only for an MCP-enabled harness, so that refusal is unreachable for a real far-side roles read and no new gate is added.
- Counted-line impact: `src/mcp/roles-resource.ts` grows by roughly 30 counted lines for the relay constant and source factory, `src/remote/mcp-relay.ts` by roughly 18, and `src/remote/serve-mcp.ts` by about 4 (178 counted today, with the args ternary edited in place), so no file approaches the 200-line limit.

## Preserved behavior

1. Far-side run resource: a remote run's resource is still served from the far host's own record after `FarSideMcp` gains a roles reader. The regression to guard against is the far-side handler losing its run reader when it gains the fifth argument. Keep `serves a remote run resource from the far-side record while the near side holds none` in `src/remote/serve-mcp.test.ts` passing.
2. Relay grace window: relayed `question` calls still hold through a link loss and re-send when it returns. The regression to guard against is the `roles` relay name or its special-cased arguments changing how `FarSideMcp` holds, re-sends or expires other calls. Keep `holds in-flight and new calls through a link loss and re-sends them when it returns` in `src/remote/serve-mcp.test.ts` passing.
3. Relayed question replay cache: a re-sent `question` call is still answered from the settled cache without registering again. The regression to guard against is the `roles` branch in `handle` running before, or replacing, the settled and pending checks. Keep `answers a re-sent settled call from the stored result without registering again` in `src/remote/mcp-relay.test.ts` passing.

## Assumptions

1. `FarSideMcp` builds its handler with four arguments today and passes its private `relay` executor to the far-side executor factory: `src/remote/serve-mcp.ts:68` `this.handler = createHandler(` with `createFarSideExecutor(this.relay, ...)` on the next line, so `relayedRolesSource(this.relay)` can be evaluated in the same constructor.
2. The far relay holds calls through a link loss, fails them when the grace window expires, and refuses a new call after expiry: `src/remote/serve-mcp.ts:182` `private relay: ToolExecutor = (tool, args, signal, identity) => new Promise<ToolResult>((resolve, reject) => {`, with the expiry message constant at line 20.
3. The local relay refuses any name other than `question`, `open` and `edit` in `decodeRelayCall`: `src/remote/mcp-relay-call.ts:43` `if (frame.tool !== OPEN_TOOL && frame.tool !== EDIT_TOOL) return refusal(unknownToolError(frame.tool));`, so the `roles` branch must run before that decode.
4. A session without an MCP-enabled harness is refused before the relay: `src/remote/entry-factory.ts:159` `else channel.send({ type: 'mcp-result', call: frame.call, text: 'MCP is not enabled for this remote session.', isError: true });`.
5. `serve-mcp.test.ts` replaces `createHandler` with a mock capturing four arguments: `src/remote/serve-mcp.test.ts:70` `createHandler: (`, returning fetch and close only, so capturing the fifth argument is a mock edit in this subplan.

## Existing functionality

1. `FarSideMcp`'s relay, which already implements hold, re-send and expiry over `mcp-call`/`mcp-result`: `src/remote/serve-mcp.ts:182` `private relay: ToolExecutor = (tool, args, signal, identity) => new Promise<ToolResult>((resolve, reject) => {`. Reused unchanged except the `roles` arguments special case.
2. `createMcpRelay`'s settled-cache answer path: `src/remote/mcp-relay.ts:10` `export function createMcpRelay(managers: Managers, send: (frame: ClientFrame) => void, restoredTab?: RestoredMcpTab) {`. The roles branch mirrors its `settle` store-and-answer.
3. `ToolExecutor` is the shape the relayed source adapts over: `src/mcp/tools.ts:29` `export type ToolExecutor = (`.
4. `readRolesListing` from `add-roles-as-mcp-resoource-1-shared-listing-reader-and-segment-codec.md`, the one local answer every relayed read returns.

## Implementation steps

1. In `src/remote/mcp-relay.ts`, add the `ROLES_RELAY` branch in `handle` after the settled and pending checks and before `decodeRelayCall`, resolving `readRolesListing(managers)` and storing the answer in `settled` as the design decision describes. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/roles-resource.ts`, export `ROLES_RELAY` and add `relayedRolesSource(relay)` with the last-known keeping described. In `src/remote/serve-mcp.ts`, pass `relayedRolesSource(this.relay)` as the fifth `createHandler` argument and special-case the `roles` frame arguments to `{}` in `relay`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Extend the `vi.mock('../mcp/handler.js')` factory in `src/remote/serve-mcp.test.ts` to capture the fifth argument as `mcpMock.roles`, following that file's hoisted mock pattern, and add the tests below. Build: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **A far-side harness's resource listing.** On a remote harness's own endpoint, `resources/list` shows the same `Roles` static entry and per-role entries as the local endpoint, relayed live from the local Janissary; during a link outage the per-role entries come from the last successfully relayed listing while reads are held or fail. Janissary renders nothing for them on either host. Source: requirements 1, 4 and 5.

## Tests

Step 6 in `src/remote/mcp-relay.test.ts`, whose managers fake has no catalog or launch directory for a real reader, with `vi.mock('../commands/roles.js', ...)` spreading the actual module (`importOriginal`) and overriding only `readRolesListing` to return a fixed text, so other consumers of that module in the import graph keep their real exports:

- `answers a relayed roles call with the local roles list text and registers no question`: an `mcp-call` frame with tool `roles` and args `{}` is answered with an `mcp-result` carrying the mocked listing text, and no question registration happens on the managers fake.
- `replays a settled roles answer for a re-sent call`: the same frame sent again is answered with the stored text even after the mocked listing changes, proving the settled cache serves the re-send (Preserved behavior 3's question case keeps passing in the same file).

In `src/mcp/roles-resource.test.ts`, with a fake `ToolExecutor`:

- `keeps the last successful relayed listing and keeps it through a failure`: `lastKnown()` is `undefined` before any success, the first successful read's text after it, and still that text after a rejected read whose error result text is the rejection message.

In `src/remote/serve-mcp.test.ts`, calling the captured `mcpMock.roles.read` (and `lastKnown`) against a real `FarSideMcp` with the handler mock from step 3:

- `relays a far-side roles read and serves the local answer`: the read sends an `mcp-call` frame with tool `roles`, args `{}`, and no `sourceId`; a matching `mcp-result` resolves the text and `lastKnown()` then returns it.
- `rejects a far-side roles read with the relayed error text`: an error `mcp-result` rejects the read with that text and leaves `lastKnown()` unchanged.
- `holds a roles read through a link loss and fails it after the grace window`: with the endpoint disconnected, the read sends no frame until the link returns inside the window and then completes on the matching result; a read started with the window already expired rejects `Janissary is not connected.` at once.

## Out of scope

- The far host's model catalog copy, which this subplan does not touch: `add-roles-as-mcp-resoource-8-far-host-local-catalog-copy.md` serves `models://catalog` from the local copy and `add-roles-as-mcp-resoource-9-local-catalog-push-and-notice.md` keeps it current.
- Advertising `roles` in `tools/list` or executing it through `createFarSideExecutor`: the name is a relay-only vocabulary word, never a tool.
- Reading or caching any roles file on the far host, and serving a far read from the kept listing during an outage: both excluded by the source plan; the kept listing feeds only `resources/list`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must report lint, typecheck and the related tests passing, including the three preserved cases.

Then, with a remote harness on a second host with MCP enabled, ask it to read `roles://catalog` and compare with the local endpoint's read: the texts match and reflect the local roles file even when the far host has a different one. Disconnect the network briefly and read again, reconnecting within 60 seconds: the read completes. Read again after the window has expired with the link still down: the read fails with `Janissary is not connected.`, while `resources/list` still lists the last known per-role entries. A far read served from the far host's own file, a read answered from kept text during the outage, or a listing that fails instead of falling back is a failure.
