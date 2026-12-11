# Hide the remote filesystem dispatch's type erasure inside operation-keyed helpers

**Complexity: 5/10** — about 55 added production lines across 3 edited files carrying 7 requirements and 8 scenarios (p=5.37)

## Goal

The remote filesystem operation table preserves each operation's concrete arguments and result at definition time through `descriptorFor`, but the three dispatch sites throw that link away: the serve-side dispatch and both refusal sites cast arguments to `never`, and the frame decoder casts a whole constructed frame. A descriptor whose decoder or path extractor mismatched its operation would compile and be caught only by per-operation tests, and on the far side a wrong path extractor would mean the containment refusal never examined the path the operation acts on. Confining the one unavoidable existential cast — the callbacks are contravariant in their decoded arguments, so heterogeneous dispatch still needs one somewhere — to operation-keyed helpers implemented over the preserved table makes the call sites typed by `RemoteFilesystemArgumentsByOperation` and leaves exactly one auditable place where the correlation is re-established, with no observable behavior change.

## Requirements

1. A new module exports `runFilesystemOperation(operation, context, args)`, generic over `RemoteFilesystemOperation` and taking arguments typed by `RemoteFilesystemArgumentsByOperation[K]` for the named operation, implemented over the existing `descriptorFor`-preserved table with at most one internal cast where contravariance requires it.
2. The same module exports `filesystemPaths(operation, args)` and `filesystemRefusal(operation, args, attempted, reason)`, each generic the same way, the refusal helper returning the classified refusal shape or the unclassified marker exactly as the descriptor's presence or absence of a refusal dictates today.
3. `RemoteFileNavigators.dispatch` in `src/remote/serve-file-navigator.ts` runs the operation through `runFilesystemOperation` with no `as never` cast at the call site.
4. `refusedPaths` and `refusalValueFor` in `src/remote/filesystem/refusal.ts` use `filesystemPaths` and `filesystemRefusal` with no `as never` casts, keeping the `rootDestination` short-circuit (an empty candidate on a root-destination operation is contained) and the classified-refusal shapes identical.
5. `decodeRequest` in `src/remote/frame/decode-filesystem.ts` builds the decoded request by explicit construction through a correlated helper (`filesystemRequestFrame(session, request, operation, args)`) rather than casting the whole frame object.
6. No observable behavior changes: the same requests run the same operations with the same decoded arguments, the same paths are examined for containment, the same refusal values and error replies are produced, and malformed frames are refused with the same text.
7. `src/remote/filesystem/operations.test.ts`, `src/remote/filesystem/grep-files-arguments.test.ts`, `src/remote/serve-file-navigator.test.ts` and `src/remote/file-navigator-refusal-contract.test.ts` pass unchanged, pinning that containment refusals and per-operation decoding did not move.

## Design decisions

- Put the helpers in a new module `src/remote/filesystem/operation-dispatch.ts` beside the table rather than in `operations.ts` itself, because `operations.ts` already sits at 196 code lines against the 200-line `max-lines` limit and the helpers cannot fit without extracting something else; the new module imports the preserved table and descriptor accessor from `operations.ts`, so the helpers are still implemented over the `descriptorFor`-preserved table and the cast, where one is needed, lives in the one new module instead of at three call sites.
- Make each helper generic over a single `K extends RemoteFilesystemOperation` taking `RemoteFilesystemArgumentsByOperation[K]`, so inside the helper the descriptor for `K` and the arguments for `K` are correlated by the type checker and the call sites — which hold the distributed request union — pass the operation and its arguments as one checked pair, leaving at most the single cast per helper that heterogeneous dispatch across all operations requires.
- Have `filesystemRefusal` return the same `{ classified: true, value } | { classified: false }` union `refusal.ts` already exports as `Refusal`, computed from the descriptor's refusal presence, so `refusalValueFor` becomes a direct delegation and the client-side caller in `src/file-navigator/remote/port-requests.ts` is untouched.
- Keep the `rootDestination` check in `refusedPaths` reading the descriptor flag through `operationDescriptor`, which needs no argument cast, and route only the path extraction through `filesystemPaths`; the short-circuit therefore stays exactly where and how it is today.
- Build the decoded frame in `decodeRequest` through `filesystemRequestFrame`, which takes the session, request id, operation and decoded arguments as correlated generics and constructs the `filesystem-request` frame from them explicitly, replacing the whole-frame cast with construction whose pairing the helper's signature checks.

## Preserved behavior

1. A request naming a path outside the workspace root runs nothing and is answered in the operation's own refusal shape. The regression to avoid is an escaping path reaching the operation, or a contained path being refused. Representative tests: `refuses an escaping or secret edit path on the far side` in `src/remote/serve-file-navigator.test.ts` and `reports an out-of-tree rename the same way on a local and a remote tree` in `src/remote/file-navigator-refusal-contract.test.ts`.
2. An operation whose result has nowhere to carry a reason is refused as an error rather than a classified refusal. The regression to avoid is a read operation silently succeeding or a mutation losing its classified refusal. Representative test: `still rejects a read whose result has nowhere to carry a reason` in `src/remote/file-navigator-refusal-contract.test.ts`.
3. Every operation still runs against the far-side workspace with its decoded arguments, including writes, edits, patches, moves and reads. The regression to avoid is dispatch reaching the wrong operation or dropping an argument the decoder carried. Representative test: `reads, lists, stats, searches, writes, and mutates inside the workspace` in `src/remote/serve-file-navigator.test.ts`.
4. A well-formed filesystem-request frame decodes to the operation with exactly the arguments its decoder carries, dropping undeclared keys, and a malformed one is refused as malformed. The regression to avoid is a decoded frame whose arguments belong to a different operation than the one named. Representative tests: `ties filesystem request arguments to their operation` and `drops undeclared filesystem arguments after validating the operation` in `src/remote/protocol.test.ts`.
5. Each operation's path extractor examines every path the operation names, including batch sources and destinations. The regression to avoid is containment examining a path the operation does not act on while the acted-on path escapes. Representative test: `extracts every path %s names` in `src/remote/filesystem/operations.test.ts`, driven by the path cases table there.

## Assumptions

1. The cast sites are `frame.args as never` at `src/remote/serve-file-navigator.ts:63`, the two `as never` casts at `src/remote/filesystem/refusal.ts:19` and line 44, and the whole-frame `as RemoteFilesystemRequest` cast at `src/remote/frame/decode-filesystem.ts:18`.
2. `operations.ts` carries 196 code lines excluding blanks and comments against the 200-line limit in `eslint.config.mjs`, so helper code added there directly would breach the limit; `src/remote/filesystem/operations.ts:81` and line 190 check the tables as `Record<..., AnyOperationDescriptor>`.
3. The preserved table accessor is `operationDescriptor` at `src/remote/filesystem/operations.ts:196`, returning `(typeof FILESYSTEM_OPERATIONS)[K]` for a named operation `K`, and the argument types are `RemoteFilesystemArgumentsByOperation` at `src/remote/protocol-frames.ts:35` with the correlated request type `RemoteFilesystemOperationRequestFor<K>` at line 80.
4. `AnyOperationDescriptor` at `src/remote/filesystem/operation-types.ts:29` is `OperationDescriptor<any>`, whose `paths`, `refusal` and `run` callbacks are contravariant in the decoded arguments, which is why heterogeneous dispatch needs one cast somewhere and the proposal accepts confining it.
5. The refusal return shape is `Refusal` at `src/remote/filesystem/refusal.ts:26`, and its only external caller is `refusalValueFor` consumed at `src/file-navigator/remote/port-requests.ts:113` and line 119, so keeping that function's signature and shape leaves the client untouched.

## Existing functionality

1. `descriptorFor` at `src/remote/filesystem/operation-types.ts:31` preserves each entry's concrete arguments and result at definition time; the helpers reuse that preserved link instead of restating any operation list.
2. `operationDescriptor` at `src/remote/filesystem/operations.ts:196` is the existing correlated accessor the refusal module already reads `rootDestination` through, and the helpers build on the same accessor.
3. `decodeFilesystemResult` at `src/remote/filesystem/operations.ts:221` is the existing precedent for a generic-over-operation helper (`RemoteFilesystemOperationResult<K>`) over the same table, and the new helpers follow its shape.
4. `RemoteFilesystemOperationRequestFor<K>` at `src/remote/protocol-frames.ts:80` already expresses the operation-to-arguments pairing the decoder needs, and `filesystemRequestFrame` returns the frame member of the same family.

## Implementation steps

1. Create `src/remote/filesystem/operation-dispatch.ts` exporting `runFilesystemOperation`, `filesystemPaths`, `filesystemRefusal` and `filesystemRequestFrame`, each generic over the named operation and implemented over `operationDescriptor`/`FILESYSTEM_OPERATIONS` with at most one internal cast per helper where contravariance requires it. Build with `$janissary/scripts/run.mjs check-diff`.
2. Rewire `RemoteFileNavigators.dispatch` in `src/remote/serve-file-navigator.ts` to call `runFilesystemOperation(frame.operation, this.context(frame.session), frame.args)`, removing the `as never` cast and the now-unused `operationDescriptor` import if nothing else in the file uses it. Build with `$janissary/scripts/run.mjs check-diff`.
3. Rewire `src/remote/filesystem/refusal.ts`: `refusedPaths` extracts candidates through `filesystemPaths` while keeping its `rootDestination` short-circuit and containment filter verbatim, and `refusalValueFor` delegates to `filesystemRefusal` passing the request's operation, arguments and extracted paths. Build with `$janissary/scripts/run.mjs check-diff`.
4. Rewire `decodeRequest` in `src/remote/frame/decode-filesystem.ts` to validate with the descriptor as today and return `filesystemRequestFrame(record.session, record.request, operation, descriptor.decode(record.args))`, removing the whole-frame cast. Build with `$janissary/scripts/run.mjs check-diff`.
5. Add `src/remote/filesystem/operation-dispatch.test.ts` driving the helpers directly (see Tests), and confirm the four suites named in Requirement 7 pass unchanged. Build with `$janissary/scripts/run.mjs check-diff`.
6. Confirm no spec or documentation text needs a change: `product/specs/remote-server.md` already describes filesystem frame validation, containment refusal and per-operation argument shapes as observable behavior, and no behavior, command, flag or key binding changes, so `help/` and `documentation/user-documentation/` are untouched. Build with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/filesystem/operation-dispatch.test.ts` (new): `filesystemPaths` returns the sources and destination for a paste-shaped argument record and the single path for a read-directory record; `filesystemRefusal` returns the classified refused-item shape for `delete` with the given attempted paths and reason, and `{ classified: false }` for `read-file`; `runFilesystemOperation` runs `read-directory` against the test workspace context and returns its listing; `filesystemRequestFrame` builds a frame whose operation and arguments are the correlated pair given. Requirements 1, 2, 3, 4 and 5.
- `src/remote/filesystem/operations.test.ts`, `src/remote/filesystem/grep-files-arguments.test.ts`, `src/remote/serve-file-navigator.test.ts` and `src/remote/file-navigator-refusal-contract.test.ts` pass unchanged. Requirement 7.
- `src/remote/protocol.test.ts` passes unchanged, pinning frame decoding including malformed-argument refusal. Requirements 5 and 6.

## Out of scope

- Changing any operation's arguments, decoder, path extractor, refusal shape, result decoder or run behavior, or the `AnyOperationDescriptor` erasure in `operation-types.ts` where the table is checked.
- Changing the `Refusal` type, `refusalValueFor`'s signature, or its client-side callers in `src/file-navigator/remote/port-requests.ts`.
- Removing `operationDescriptor`'s remaining callers in tests, or routing them through the new helpers.
- Any spec, `help/` or user-documentation change; no observable behavior changes.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it is clean. Then run `npx vitest run src/remote/filesystem/operation-dispatch.test.ts src/remote/filesystem/operations.test.ts src/remote/filesystem/grep-files-arguments.test.ts src/remote/serve-file-navigator.test.ts src/remote/file-navigator-refusal-contract.test.ts src/remote/protocol.test.ts` and confirm all six suites pass. The visible failure this guards against is a remote navigator operation acting on a path containment never examined, or a decoded frame pairing one operation's name with another's arguments, which the unchanged containment, refusal-contract and protocol suites would each show.
