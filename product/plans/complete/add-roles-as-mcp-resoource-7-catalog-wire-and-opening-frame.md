# Add the catalog to the provision frame, the models-catalog frame, and the opening-frame builder

**Complexity: 5/10** — ~80 added lines across 7 files, 5 requirements, 6 scenarios (p=5.44)

Source plan: `./product/plans/complete/add-roles-as-mcp-resoource.md`. Depends on: `add-roles-as-mcp-resoource-5-local-endpoint-roles-wiring.md`.

## Goal

Put the local model catalog on the remote wire and extract the builder that produces a session's opening frame. A `provision` frame optionally carries the catalog as plain JSON in the catalog-file shape, a new client frame `models-catalog` carries it for every later send, both decode through `decodeModelCatalog`, and the protocol version moves to 54 so a peer of another version is refused at the handshake instead of silently keeping its own catalog. The far side drops `models-catalog` frames at this checkpoint; applying them to the run host is `add-roles-as-mcp-resoource-8-far-host-local-catalog-copy.md`, and sending them on change and on ready is `add-roles-as-mcp-resoource-9-local-catalog-push-and-notice.md`.

## Requirements

1. The `provision` client frame carries an optional `catalog` field holding the catalog object in the catalog-file shape, and the `attach` frame is unchanged and carries no catalog; the local side's opening builder puts the current snapshot on every provision it builds (source requirement 19).
2. A new client frame `{ type: 'models-catalog'; catalog: ModelCatalog }` exists in the frame union and the admitted-types table, travels as plain JSON with no base64 field entries, and is refused by the receiving side as malformed when its `catalog` is absent or fails `decodeModelCatalog`; a `provision` whose `catalog` is present but fails to decode is likewise malformed, while a `provision` without `catalog` still decodes for the existing frame senders in tests (source requirement 19, wire half).
3. `REMOTE_PROTOCOL_VERSION` is 54, with a `// Version 54 ...` changelog comment above it in `src/remote/protocol.ts` stating what the version adds, so the existing exact-version handshake refuses a version-53 peer before any frame can be misread (source requirement 19, version half).
4. The extracted `openingFrame` builder in the new `src/remote/opening-frame.ts` returns exactly the frame `onAttached` builds today for both branches: an attach with its session, restore and terminate flags and the caller's origin, and no catalog; or a provision with label, project tokens, git identity, origin, depth when defined, and the catalog, using `getProjectTokens` and `getGitIdentity` itself (source requirement 19, builder half).
5. The far server's dispatch accepts a decoded `models-catalog` frame without refusing the session at this checkpoint: the frame is dropped by an explicit dispatch case, never reaching the `Unexpected remote frame` refusal, until `add-roles-as-mcp-resoource-8-far-host-local-catalog-copy.md` replaces that case with application to the provisioned run host (interim wire behavior).

## Design decisions

- In `src/remote/protocol-frames.ts`, add `catalog?: ModelCatalog` to the `provision` member at line 121 by editing that member in place, add the `models-catalog` member beside it, add `'models-catalog': true` to `CLIENT_FRAME_TYPES` at line 337, and import the `ModelCatalog` type from `../models/catalog-file.js`. The file is at 187 counted lines today; these edits add about 3 counted lines and stay under the limit. The `attach` member at line 108 is untouched.
- The catalog travels as plain JSON in both frames, so `src/remote/base64-fields.ts` gets an empty `'models-catalog': []` entry in its exhaustive `BINARY_FIELDS` record at line 14 and no entry for the new `provision` field; a 20 to 30 KB frame line passes intact because the far side reads stdin in raw mode [Assumption 6], as large `acp-run` frames already do. Without the empty entry the compiler refuses the new frame type, which is the point of the exhaustive tables.
- In `src/remote/frame/decode-provision.ts`, add one catalog-field decoder over `decodeModelCatalog` used by `decodeProvision`: when the record has no `catalog` key the field is absent and the frame decodes as today; when the key is present the decoded catalog is included, and a present value that fails to decode makes the whole `provision` malformed, with the same strictness `decodeTokens` applies to its field. Add a `decodeModelsCatalog(record)` decoder in the same module requiring a decodable `catalog` and returning the `models-catalog` frame or malformed, and add its case to `decodeKnownFrame` in `src/remote/frame/decode.ts` so the `never` default at line 35 stays exhaustive [Assumption 3].
- Bump the version in `src/remote/protocol.ts` by editing the constant at line 301 from 53 to 54 and adding the `// Version 54` comment lines directly above it in the existing changelog style, naming the optional provision catalog and the `models-catalog` frame and stating that a version-53 peer would drop them after the handshake had passed. The `mentions the current version in the source changelog` test requires the literal `Version 54` before the constant.
- Create `src/remote/opening-frame.ts` exporting `openingFrame(options)` taking one options object with fields `session` (the attach session id, `undefined` for a provision), `restore`, `terminate`, `label`, `depth`, `origin` (the object `provisionOrigin(managers)` already computes) and `catalog` (the catalog to carry on a provision, ignored on an attach), and returning the `ClientFrame` to send. It calls `getProjectTokens()` and `getGitIdentity()` itself for the provision branch and imports nothing from `src/remote/entry-factory.ts`, because `provisionOrigin` stays in `entry-factory.ts` and its result is passed in, which keeps `import-x/no-cycle` clean. In `entry-factory.ts`, `onAttached` keeps its attach-versus-provision decision at lines 103 to 115 and sends `openingFrame(...)` with `managers.models.snapshot()` as the catalog argument; moving the two frame literals and their two imports out of the 199-counted-line file is what leaves room for the sink calls in `add-roles-as-mcp-resoource-9-local-catalog-push-and-notice.md`, and `src/remote/channel/index.ts` at exactly 200 counted lines is not touched.
- In `src/remote/serve.ts`, add an explicit `case 'models-catalog': { return; }` to `dispatch` before its `default` refusal at line 147. The far server therefore decodes and drops the frame at this checkpoint instead of refusing the session, and no local code sends the frame yet, so the drop is unreachable in production until the ninth subplan sends it and the eighth subplan applies it. The case is replaced, not extended, by the eighth subplan.

## Preserved behavior

1. None found. Relayed attach behavior and its replay are preserved in `add-roles-as-mcp-resoource-9-local-catalog-push-and-notice.md`, where the local send enters the attach-result handling; this subplan's opening-frame extraction is pinned as a requirement here by exact-frame unit tests and by the unchanged exact `attach` assertions in the updated fixtures, because an attach frame change would break relaying into a parked peer.

## Assumptions

1. The `provision` frame today carries label, tokens, identity, origin and depth with no catalog: `src/remote/protocol-frames.ts:121` `| { type: 'provision'; label: string; tokens?: ProjectTokens; identity?: GitIdentity; origin?: string; depth?: number }`.
2. The remote protocol version is 53 with its changelog directly above: `src/remote/protocol.ts:301` `export const REMOTE_PROTOCOL_VERSION = 53;`.
3. Every frame type needs an entry in three exhaustive tables checked by the compiler: `src/remote/protocol-frames.ts:337` `export const CLIENT_FRAME_TYPES: Record<ClientFrame['type'], true> = {`, `src/remote/base64-fields.ts:14` `export const BINARY_FIELDS: Record<RemoteFrame['type'], readonly BinaryField[]> = {`, and the `never` default of `decodeKnownFrame` at `src/remote/frame/decode.ts:35` `function unhandledRemoteFrame(type: never): never {`.
4. `onAttached` owns the attach-or-provision choice: `src/remote/entry-factory.ts:106` `type: 'attach', session: channel.sessionId, ...(state.resuming && { restore: true }), ...provisionOrigin(managers),` and `src/remote/entry-factory.ts:111` `type: 'provision', label, tokens: getProjectTokens(), identity: getGitIdentity(), ...provisionOrigin(managers),`.
5. `ModelCatalogManager.snapshot()` returns a copy of the local in-memory catalog: `src/models/manager.ts:57` `snapshot(): ModelCatalog {`, and `decodeModelCatalog` validates a catalog object: `src/models/catalog-file.ts:36` `export function decodeModelCatalog(value: unknown): ModelCatalog | undefined {`.
6. The far side puts its stdin in raw mode, so frame lines are not cut by a terminal's line limit: `src/remote/serve-start.ts:44` `if (process.stdin.isTTY) process.stdin.setRawMode(true);`.

## Existing functionality

1. `decodeProvision` and its per-field decoders, the module the catalog decoder joins: `src/remote/frame/decode-provision.ts:38` `export function decodeProvision(record: Record<string, unknown>): DecodeResult {`.
2. `decodeModelCatalog`, the one catalog validator both decoders reuse: `src/models/catalog-file.ts:36` `export function decodeModelCatalog(value: unknown): ModelCatalog | undefined {`.
3. `forwardCatalogChanges` is not used here; the far-side reuse is the eighth subplan's. The snapshot source for the provision catalog is `ModelCatalogManager.snapshot` at `src/models/manager.ts:57`, already used by the local catalog reader at `src/mcp/manager.ts:95`.
4. The protocol tests that pin version and admitted frames: `src/remote/protocol.test.ts:1498` `expect(REMOTE_PROTOCOL_VERSION).toBe(53);` (updated to 54 here) and the admitted client list at `src/remote/protocol.test.ts:1520`, plus the decodes-every-admitted-type sweep that automatically requires `models-catalog` to answer malformed rather than unknown when sent without fields.

## Implementation steps

1. Wire: edit `src/remote/protocol-frames.ts` (provision field, `models-catalog` member, admitted entry, type import), `src/remote/base64-fields.ts` (empty entry), `src/remote/frame/decode-provision.ts` (catalog field decoder, `decodeModelsCatalog`, use in `decodeProvision`), `src/remote/frame/decode.ts` (dispatch case), and `src/remote/protocol.ts` (version 54 with changelog comment). The `attach` frame, `relayPeer` and `RemoteServer.attach` stay unchanged. Build: `$janissary/scripts/run.mjs check-diff`.
2. Local builder: create `src/remote/opening-frame.ts` with `openingFrame` as designed, rewire `onAttached` in `src/remote/entry-factory.ts` to send it with `managers.models.snapshot()`, and remove the imports that only the inline literals used. In `src/remote/serve.ts`, add the interim drop case for `models-catalog`. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update the test fixtures that now reach `managers.models.snapshot()` through `onAttached`: in `src/remote/manager.test.ts`, `src/remote/attach.test.ts` and `src/sessions/harness-roundtrip.test.ts`, every managers fixture passed to `RemoteManager` that drives a handshake gains `models: { snapshot }` returning one fixed small catalog per file (the value `{ claude: [{ id: 'fixture-model' }] }` in each file), so exact `attach` assertions stay byte-identical and any exact `provision` assertion expects that same `catalog`. The managers casts in `src/remote/resume.test.ts` never drive a handshake, so they need no stub unless `check-diff` proves a case reaches `onAttached`. In `src/remote/serve-detach-query.test.ts`, guard the cases that bind a real `jp-…/peer.sock` socket with the same `peerSocketPathTooLong` `skipIf` as `src/remote/serve.test.ts`: this is a green-unblocking expansion only, because a deep `TMPDIR` pushes that path past Darwin's 104-byte `sockaddr_un` limit and `listen` fails with EINVAL on the unmodified tree, and the cases still run wherever the path fits. Update the protocol pins (`is 54`, admitted client list gains `models-catalog`) and add the tests below. Build: `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/remote/protocol.test.ts`:

- `round-trips a provision catalog and a models-catalog frame`: encoding then decoding a provision carrying a catalog object and a `models-catalog` frame returns both frames with the catalog as plain JSON on the wire, not base64.
- New rows in the malformed-frame table beside `provision without a label` at line 847: a provision with a non-object `catalog`, a provision whose catalog record is missing `id`, and a `models-catalog` without `catalog` are each malformed, while the existing decodes-every-admitted-type sweep covers `models-catalog` sent with no fields.

In the new `src/remote/opening-frame.test.ts`:

- `builds a provision carrying the catalog with its tokens, identity, origin and depth`: the returned frame equals the provision literal `onAttached` built before, plus the passed catalog, with depth omitted when undefined.
- `builds an attach with its restore, origin and terminate flags and no catalog`: the returned frame equals the exact attach literal the manager tests assert today, with no `catalog` key even though a catalog was passed.

The updated fixture files keep their existing exact-frame assertions passing under step 3, with provision expectations gaining the fixed catalog.

## Out of scope

- Applying a `models-catalog` frame or admitting against any received catalog on the far host: `add-roles-as-mcp-resoource-8-far-host-local-catalog-copy.md`, which replaces the interim drop case.
- Sending `models-catalog` on change or on ready, and the notifications-feed line: `add-roles-as-mcp-resoource-9-local-catalog-push-and-notice.md`, which swaps the direct `snapshot()` call here for the sink's `opened()`.
- Carrying the catalog on `attach`, or changing `relayPeer` or the parked peer's 1024-character pre-attach limit: excluded by the source plan, because a relayed attach is written by the relaying process with only session and restore fields.
- Any spec or help text for version 54: `add-roles-as-mcp-resoource-10-discovery-specs-and-help.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must report lint, typecheck and the related tests passing, including the updated fixture suites.

Then confirm the interim wire state by reading the diff: a provision built by `openingFrame` carries `catalog`, an attach built by it is byte-identical to the literal it replaced, `decodeKnownFrame` has a `models-catalog` case, and `RemoteServer.dispatch` drops the frame without refusing. In a scratch remote session at this checkpoint the far host still serves its own catalog, which is the expected state before the eighth subplan; a malformed refusal of a valid provision catalog, a catalog on an attach frame, or an `Unexpected remote frame "models-catalog"` refusal is a failure.
