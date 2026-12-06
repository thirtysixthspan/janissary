# Keep a delegated run record's identity fixed after publication

**Complexity: 1/10** — 2 production lines in 1 file, 3 requirements, 1 scenario (p=3.35).

## Goal

A run record is the delegation registry's unit of truth: the registry map is keyed by the record's `runId`, and every ownership check filters on the record's `caller`. `RunRecord` declares both fields mutable, and `RunRegistry.publish` and `get` hand out the same object stored in the map, so any holder can reassign the identity the registry depends on. A later producer that rewrites `caller` makes the record invisible to its owner's list and immune to `discardCallerSession`; one that rewrites `runId` disconnects the record from its map key and from its `harness://runs/<runId>` link. All of that happens silently. Marking the two identity fields readonly removes the compile-time write path while leaving settlement free to mutate the state fields it owns.

## Requirements

1. `RunRecord.runId` and `RunRecord.caller` are readonly, so no code can assign to either after a record is published.
2. `RunRegistry` keeps its map keyed by the published run ID and keeps filtering ownership on the published caller, while the settlement functions keep mutating only `status`, `reason`, `updatedAt`, `resumeAt`, `progress`, `pendingClarification`, `answer`, `childLabel`, `childProcessId`, and `terminalStatus`.
3. A compile-time pin in the colocated test records that assigning either identity field is a type error, and every production file still typechecks.

## Design decisions

- **Readonly on the two identity fields, not on the whole record.** Settlement, progress, clarification, answer, and child attachment all mutate the record through the same object the registry holds; only identity must be fixed. Making the whole record `Readonly` would force a copy-on-write redesign for no gain.
- **Keep the TypeScript boundary.** A cast or a mutable alias can still bypass `readonly`, so this closes the ordinary write path rather than making identity tamper-proof at runtime. The entry's Proposal Risk already rates that residual risk 1/10, and a runtime freeze would complicate the JSON-compatible record for a guarantee no caller needs today.
- **Pin the guarantee where it lives: the type system.** A runtime assertion cannot observe `readonly`, so the pin is an assignment under `@ts-expect-error` in the colocated test, following the `void`-referenced pattern already used in `src/message/file-navigator.test.ts`. Production code is the part the compiler actually guards: the server `tsconfig.json` includes every `src/**/*.ts` file except tests, so any shippable assignment to an identity field fails `tsc` and `check:diff`.

## Preserved behavior

1. Publishing, lookup, listing, caller-session discard, and child-tab retention keep their current behavior. Pinned by `discards records when the caller session ends and hides them from a reused label` and `keeps the terminal snapshot and run link readable after the child tab closes` in `src/harness/delegation/run.test.ts`.
2. The first terminal outcome still latches and every settlement function still ignores later reports. Pinned by `keeps the first terminal outcome in every race and ignores the loser` in `src/harness/delegation/run.test.ts`.
3. The status projection still emits exactly `runId`, `status`, `reason`, `updatedAt`, plus `resumeAt` when known. Pinned by `projects an empty list as runs: [] and a populated entry with exactly the shared shape` in `src/harness/delegation/run.test.ts`.

## Assumptions

1. `src/harness/delegation/run-record.ts:26` declares `RunRecord` as a plain mutable object type, so `readonly` modifiers are the smallest change that removes the write path.
2. `src/harness/delegation/run-registry.ts:17` stores the created record under `record.runId` and `src/harness/delegation/run-registry.ts:53` filters on `record.caller`, so both fields are identity inputs to registry behavior.
3. No producer assigns to either field today: a repository-wide search for `.runId =` and `.caller =` finds no assignment in `src/`.

## Existing functionality

1. `src/harness/delegation/run-record.ts:18` already declares `RunCaller` as `Readonly<{ label: string; incarnation: string }>`, so the caller's inner fields are protected; only the `caller` reference itself is mutable.
2. `src/harness/delegation/run-record.ts:41` declares `RunRecordInit` as `Readonly<...>`, and `createRunRecord` copies the caller (`caller: { ...init.caller }`), so publication already snapshots the inputs; the record just does not keep them fixed afterwards.
3. `src/message/file-navigator.test.ts:7` and `src/remote/protocol.test.ts:441` show the repository's `@ts-expect-error` pattern for pinning a compile-time refusal in a colocated test.

## Implementation steps

1. In `src/harness/delegation/run-record.ts`, mark `runId` and `caller` as `readonly` on `RunRecord`. Leave every other field and both helper types unchanged.
2. In `src/harness/delegation/run.test.ts`, add a never-invoked helper that assigns to both identity fields under `@ts-expect-error` and is referenced with `void`, matching the existing pin at `src/message/file-navigator.test.ts:7`. It documents the invariant in an editor and in any future test typecheck without mutating anything at runtime.
3. In `product/specs/harness.md`, add a short paragraph stating that a delegated run's identity is fixed at publication: its run ID never changes, its owning caller never changes, and retention and settlement act on that fixed identity.
4. Run `$janissary/scripts/run.mjs check-diff` and leave the tree green.

## Tests

`src/harness/delegation/run.test.ts`:

- The identity fields are readonly: a never-invoked helper assigns to `record.runId` and `record.caller` under `@ts-expect-error`, referenced with `void` so lint keeps it. The existing settlement, projection, retention, and discard tests keep passing unchanged, which proves the modifier did not disturb the mutable state fields.

## Out of scope

- Runtime immutability such as freezing the record or its identity properties; a cast can still bypass the modifier, as the entry's Proposal Risk records.
- Registry API changes such as returning defensive copies, which settlement's shared-object mutation rules would contradict.
- Deriving the status vocabulary from classified lists; that is a separate branch-backlog entry.

## Verification

`$janissary/scripts/run.mjs check-diff`

Then read `src/harness/delegation/run-record.ts` and confirm both `runId` and `caller` carry `readonly`, and confirm the existing `run.test.ts` cases still pass unchanged so settlement still mutates every state field it owns.
