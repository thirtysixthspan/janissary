# Define and validate directory server protocol frames

**Complexity: 6/10** — ~230 added lines across 6 existing files and 32 protocol and compatibility scenarios (p=6.33)

## Goal

Establish the version-55 wire contract on the existing SSH channel so the near-side tunnel and far-side directory listener can land independently.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: None. This codec refers to no registry, listener, or socket types.

## Requirements

1. Admit start, cancellation, stop confirmation, listener release, and owner revocation, with correlation on every answered operation. Source requirements 37 and 44 and implementation step 8 describe a remote-host HTTP server and correlated stop failures.
2. Return distinct started, exact-match, and covered results with enough identity and path information to reuse the right listener and build its local URL. Source requirements 10–13 and 38 describe directory reuse and the forwarded URL.
3. Admit directional open, data, credit, EOF and close traffic for independent TCP streams. Source requirement 38 and implementation step 8 specify a TCP tunnel over the existing connection.
4. Preserve arbitrary bytes through one canonical base64 layer. Source implementation step 8 specifies base64 TCP data frames.
5. Refuse malformed identities, illegal result combinations, overlong data, invalid credit or port values, and unsupported frame directions at admission or dispatch. Source implementation step 8 integrates with the current frame validation.
6. Refuse a version-54 peer before provisioning or relaying frames. Source implementation step 8 specifies protocol version 55 and exact-version negotiation.

Source requirements: 10–13, 37, 38, 44. Later subplans exercise the runtime behaviors associated with these frame contracts.

## Design decisions

- A start carries the request ID, the issuing tab incarnation as owner, and an absolute POSIX target. The result echoes the request, then carries a typed failure reason or a status of started, exact, or covered with the live server ID, its actual owner, canonical directory, target-relative suffix, directory or file presentation, and far listen port. Use an empty suffix for the grant root and encode URL segments on the near side. Workspace authority, canonicalization and symlink checks belong to the receiving peer.
- Start cancellation carries the original request and owner. It may abort a pending acquisition or release the newly acquired handle identified by that request. Exact and covered results reuse an existing handle outside the canceled request's lifetime. A separate owner revoke targets all server grants of that incarnation on the current peer. Both operations are safe to repeat.
- Stop-request carries the operation ID and server ID. Stop-result echoes both and carries either a refusal with a reason or a remote-issued release token confirming that the stop may complete. Sending this result leaves the listener serving. Once the near side receives and accepts the matching successful result, it sends stop-release with the same IDs and token. Stop-released acknowledges disposal of that grant. Release can be retried after reconnect with those same fields. An unconfirmed stop request is never replayed.
- Open identifies an existing server ID and a fresh, transport-scoped connection ID. The open result echoes both with acceptance or a refusal reason. The peer gets the dial endpoint from its own live handle. Both duplex directions carry connection ID and server ID and have distinct frame names. EOF shuts down one write direction, while close aborts the stream. Link loss or replacement invalidates the transport's stream IDs.
- Use a 16 KiB maximum decoded data chunk and a 64 KiB initial credit window per direction, available after accepted open. Credit frames replenish the processed byte count after the destination accepts or drains its write. Reject individual credit amounts outside 1–65536, and enforce the window against outstanding bytes at each stream. The decoder bounds input before base64 allocation, checks canonical padding, and returns raw Buffer bytes.

## Preserved behavior

1. Existing terminal output retains its UTF-8 base64 encoding, including newlines and control bytes. `src/remote/protocol.test.ts`, “round-trips an output holding a newline and a control byte, base64 on the wire”.
2. SQL artifact chunks stay single-layer canonical base64. `src/remote/protocol.test.ts`, “carries artifact bytes verbatim rather than base64-encoding them twice”.
3. Ordinary attach to a parked peer under a different version leaves it parked, and explicit termination still reaches it with the legacy attach and shutdown encodings. `src/remote/serve.test.ts`, “shuts down a real parked peer whose record carries %s, while an ordinary attach into a mismatched one stays refused”.

## Assumptions

1. `src/remote/protocol.ts:322` `REMOTE_PROTOCOL_VERSION` is 54 before this change.
2. `src/remote/protocol.ts:380` `decodeFrame` currently admits the union of recognized types. The receiving dispatchers enforce which direction they accept.
3. `src/remote/protocol.test.ts:1637` “keeps the two directions disjoint” pins distinct type names for each direction.
4. `src/remote/serve-detach.ts:188` `record.version !== REMOTE_PROTOCOL_VERSION` enforces the parked peer's ordinary relay version.

## Existing functionality

1. `src/remote/protocol-frames.ts:344` `CLIENT_FRAME_TYPES` and `SERVER_FRAME_TYPES` use compile-time exhaustiveness.
2. `src/remote/base64-fields.ts:14` `BINARY_FIELDS` requires an entry per admitted type.
3. `src/remote/frame/decode.ts:41` `decodeKnownFrame` enforces exhaustive codec dispatch.
4. `src/remote/frame/decode-sql.ts:27` `decodedBytes` is the existing canonical base64 validation.
5. `src/remote/frame/decode-shared.ts:20` `positiveInteger` rejects fractional, nonfinite and unsafe integers.
6. `src/remote/serve.ts:148` `Unexpected remote frame` is the far dispatch refusal. `src/remote/channel/index.ts:230` applies the matching near dispatch failure.

## Implementation steps

1. Add `src/remote/directory-server-frames.ts` with `DirectoryServerClientFrame` and `DirectoryServerServerFrame` unions. The client control types are `directory-server-start`, `directory-server-cancel-start`, `directory-server-stop-request`, `directory-server-stop-release`, `directory-server-owner-revoke`, and `directory-tunnel-open`. The server answers are `directory-server-start-result`, `directory-server-stop-result`, `directory-server-stop-released`, and `directory-tunnel-open-result`. The duplex type names use `directory-tunnel-client-` and `directory-tunnel-server-` with the suffixes `data`, `credit`, `eof`, and `close`. Publish the bounds and typed family predicates for each direction from the same module. Compose the unions into `src/remote/protocol-frames.ts`. Move both exhaustive admission records out of that near-limit file into `src/remote/protocol-frame-types.ts` and update their direct consumers `src/remote/protocol.ts` and `src/remote/protocol.test.ts` together. Source imports use NodeNext `.js` specifiers.

   In the same checkpoint, add `src/remote/frame/decode-directory-server.ts` and delegate its cases from the exhaustive switch in `src/remote/frame/decode.ts`. Move the canonical decode helper to `src/remote/frame/decode-shared.ts` and update its existing SQL caller in `src/remote/frame/decode-sql.ts`. Validate nonempty identities of at most 128 characters, path and suffix shape, port range 1–65535, result discriminants and their required fields, credit and raw byte data. For a malformed frame use the existing malformed-frame result. Update `src/remote/base64-fields.ts` for every new kind and add a raw bytes field shape for the two data frames. `src/remote/protocol.ts` encodes the Buffer directly for that shape and retains the existing text, list and records branches.

   Bump `REMOTE_PROTOCOL_VERSION` to 55 with the preceding `Version 55` history near the constant. Document the contract in `product/specs/remote-server.md`. Update the literal frame, binary-field, and version expectations in `src/remote/protocol.test.ts` and add the new family tests in `src/remote/frame/decode-directory-server.test.ts`. This file set compiles with no directory production sender or consumer. Existing default dispatch refuses an unhandled frame, and the later transport owners use the new direction predicates when admitting the family. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## Tests

- `src/remote/protocol.test.ts` covers version 55, refusal of version 54 before provisioning, disjoint complete direction lists and binary field presence for exactly the two new data kinds. Round-trip non-UTF-8 bytes including NUL, newline and 0xff through each direction and compare independently authored wire values. Keep the legacy terminal and SQL artifact fixtures green.
- `src/remote/frame/decode-directory-server.test.ts` covers provision target shape, start result variants, cancel and owner revoke scope keys, stop result variants and required release tokens, release correlation, open acceptance and refusal, directional EOF and close, invalid or empty IDs, invalid ports and credit amounts, and empty, noncanonical or overlong base64 input. Verify the family predicates select the proper side from a decoded frame.
- Keep the ordinary versus terminate parked-peer compatibility case in `src/remote/serve.test.ts` green.

## Out of scope

Listener binding and workspace admission, socket dispatch, credit accounting, resource revocation, reconnect reconciliation, and command replies land with their owning services.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch app, provision the same remote project with matching version-55 builds and confirm an ordinary remote shell starts and sends terminal output. Repeat with a version-54 far host and confirm the mismatch names 54 and 55 before a workspace starts. Read the two direction maps and binary map against the codec tests and confirm the new contract leaves existing terminal and SQL bytes unchanged.
