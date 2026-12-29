# Share the remote run clone result type
**Complexity: 2/10** — About 5 added lines across 2 production files and 5 type cases (p=3.59).

## Goal

Make the compiler reject a clone reply that reports both a directory and a failure. The remote server already sends one outcome per request. Its clone service should use the same type as the reply it builds.

## Requirements

1. The compiler rejects a result containing both a directory and an error for either service method. The backlog asks for “one result type for a remote run clone, so the server can't build an answer the wire format forbids.”

## Design decisions

- Import the existing result union directly in the service and the frame handler. The backlog calls for deleting the second definition, and the wire contract already allows all three outcomes.
- Spread the result into the reply and substitute the action-specific fallback for an empty error. The backlog explicitly calls out the “empty-error fallback.”

## Preserved behavior

1. A create publishes its directory only after setup finishes. “publishes lookup only after full readiness, not on clone start” guards against exposing a partial clone.
2. Each directory, error or empty release answer carries its request id. “maps the service's exact %s result for %s to the request id” guards against lost ids or extra payload fields.
3. An empty failure message becomes an action-specific error. “falls back to an action-specific message when a service failure has no text” guards against sending an invalid empty error.
4. A synchronous exception becomes a reply for that request. “converts a synchronous service throw into a correlated error” guards against losing the request.
5. A rejected promise becomes a reply for that request. “converts a rejected service promise (%s) into a correlated error” guards against unhandled rejections.
6. The codec preserves all three reply shapes. “round-trips a directory, an id-only and an error result” guards against changing the wire format.
7. The decoder refuses a mixed reply. “refuses a result with %s” covers “directory and error” and guards against accepting an ambiguous answer.

## Assumptions

1. Both service methods promise the same result shape at src/remote/serve/run-clones.ts:57 and src/remote/serve/run-clones.ts:68, marked by “Promise<RemoteRunCloneResult>”.
2. The wire frame already uses the strict union at src/remote/protocol-frames.ts:274 with “& RemoteRunCloneResult”.

## Existing functionality

1. Reuse “RemoteRunCloneResult” at src/remote/run-clone-frames.ts:8 for the service and its caller.
2. Reuse “fallback” at src/remote/serve/acp/frames.ts:38 for empty error text.
3. Follow the negative type assertion at src/agent/types.test-d.ts:12 using “@ts-expect-error”.

## Implementation steps

1. Replace the local RemoteRunCloneResult in src/remote/serve/run-clones.ts with a direct type import from src/remote/run-clone-frames.ts. Update the import in src/remote/serve/acp/frames.ts in the same step. In answerRunClone, normalize empty errors once and spread the result into the correlated reply. A successful release still sends only the frame type and request id. Run $janissary/scripts/run.mjs check-diff.
2. Add src/remote/serve/run-clones.test-d.ts to check the service's public return types. Run $janissary/scripts/run.mjs check-diff.
3. Clarify the empty error fallback in the Run clones section of product/specs/remote-server.md. Run $janissary/scripts/run.mjs check-diff.

## Tests

- For requirement 1, use src/remote/serve/run-clones.test-d.ts to reject mixed directory and error results for create and release. Check that a directory, an error and an empty release remain valid.
- Run src/remote/serve/run-clones.test.ts, src/remote/serve/acp/frames.test.ts and src/remote/protocol.test.ts for preserved behaviors 1 through 7.

## Out of scope

Clone lifecycle, protocol version, decoder rules and user commands.

## Verification

Run $janissary/scripts/run.mjs check-diff. Review the emitted reply against the Run clones section and run `npm --silent run test:server -- src/remote/serve/run-clones.test.ts src/remote/serve/acp/frames.test.ts src/remote/protocol.test.ts`. Expect all three suites to pass. An extra field in a release reply, a changed request id or a blank error would fail the frame assertions.
