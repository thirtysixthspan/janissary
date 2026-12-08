# docs(delegation): correct the OpenCode variant claim

**Complexity: 1/10** — documentation-only: 3 added lines across 2 production files, 3 production requirements, no new tests or units (p=3.33)

## Goal

The pull request description says an OpenCode child's model variant is applied through its own private session and read back, but no launch can request an OpenCode effort: both production run services supply `variantsFor` as a function returning undefined, so admission refuses every OpenCode effort before a run exists. Correct the description so it states the real limitation, and align the `effort` field description, the `selectOpenCodeSession` doc comment, and the harness spec with it, without changing launch behavior.

## Requirements

1. The pull request description's design-decisions paragraph says the OpenCode child's model is applied through its private session and the measured model is read back, and that an OpenCode effort is refused at admission today because neither host enumerates model variants.
2. The same paragraph documents `effort` as the child effort for Claude and Codex and as an OpenCode model variant only when the launching surface can validate it.
3. The `effort` field description in `src/mcp/tools.ts` documents the same distinction.
4. The `selectOpenCodeSession` doc comment in `src/harness/delegation/opencode-session.ts` notes that admission refuses OpenCode effort until a surface supplies a variant list, so the adapter applies only the model in production.
5. `product/specs/harness.md` § Delegated child launch records that neither host enumerates OpenCode model variants today, so an OpenCode effort is refused at admission on both hosts.
6. No launch behavior changes, and the existing admission and session-selection tests in `src/harness/delegation/run.test.ts` pass unchanged.

## Design decisions

- Keep the adapter's variant support and its tests. The capability is real and exercised through injected fakes; only the claim that a production launch reaches it is wrong.
- Correct the description clause in place rather than deleting it, so the design decision stays recorded and accurate about what the private session applies and measures.
- Update the `effort` field in `src/mcp/tools.ts` because it is the only place the harness MCP tool's `effort` field is documented, and its current wording implies an OpenCode variant is available.
- Add one sentence to the `selectOpenCodeSession` comment rather than restructuring it: the function's behavior is unchanged, and the sentence explains why its variant branch is unreachable in production.
- Add one sentence to the existing spec paragraph. The spec's description of the adapter stays true; what was missing is the admission limitation that keeps every OpenCode effort from reaching it.

## Preserved behavior

1. An OpenCode effort with no validating surface is refused as an invalid request before any record or workspace request. Regression to guard: admitting the effort unchecked. Representative test: `refuses an OpenCode effort when no capabilities are supplied instead of skipping the variant check` in `src/harness/delegation/run.test.ts`.
2. The adapter still validates, applies, and measures a variant when a session supplies the model's variant list. Regression to guard: dropping the variant from the applied or measured combination. Representative test: `discovers the private session through the tab terminal and applies the variant in order` in `src/harness/delegation/run.test.ts`.
3. Both production run services still supply an empty variant list, so an OpenCode effort stays refused on the local and far hosts. Regression to guard: wiring a variant list that no surface can validate. Representative test: `refuses an OpenCode effort when no capabilities are supplied instead of skipping the variant check` plus the empty `variantsFor` at `src/harness/delegation/local-service.ts:18` and `src/remote/serve-delegation.ts:100`.

## Assumptions

1. `src/harness/delegation/local-service.ts:18` supplies `variantsFor: () => {}`, so the local host never enumerates variants.
2. `src/remote/serve-delegation.ts:100` supplies `variantsFor: () => {}` with the comment that both hosts refuse the effort instead of validating it against half a catalog.
3. `src/harness/delegation/admission.ts:132` reads `capabilities.variantsFor(harness, model)` and refuses with `The installed ${harness} cannot enumerate variants.` when it is undefined.
4. `src/harness/index.ts:19` defines `effortArg`, which returns undefined for OpenCode: OpenCode has no effort flag.

## Existing functionality

1. `src/harness/delegation/opencode-session.ts` already owns variant capability checks, application, and measurement through `selectOpenCodeSession`; only its doc comment changes.
2. `src/mcp/tools.ts` already declares the harness tool's `effort` field; only its description string changes.
3. `product/specs/harness.md` already documents the delegated child launch, model/effort admission, and OpenCode session selection; one sentence is added to the existing paragraph.

## Implementation steps

1. Rewrite the design-decisions clause in the pull request description: the OpenCode child's model is applied through its private session and the measured model is read back, never trusted from launch metadata; an OpenCode effort is refused at admission today because neither host enumerates model variants; `effort` is the child effort for Claude and Codex and an OpenCode variant only when the launching surface can validate it. Keep every other paragraph byte-for-byte and leave the title untouched.
2. Change the `effort` description in `src/mcp/tools.ts` to state that distinction.
3. Add the admission-limitation sentence to the `selectOpenCodeSession` doc comment in `src/harness/delegation/opencode-session.ts`.
4. Add the admission-limitation sentence to the Delegated child launch paragraph in `product/specs/harness.md`.

Build with `$janissary/scripts/run.mjs check-diff` after the comment and schema edits.

## Tests

This is a documentation-only plan: it changes a comment, a schema description string, a spec paragraph, and the pull request description, with no application behavior change. No new automated coverage is added. The existing admission and session-selection tests in `src/harness/delegation/run.test.ts` must pass unchanged, and `npm --silent run check:diff -- --quiet` covers lint, typecheck, and those tests. The documents are verified by reading them back: the corrected description paragraph must not claim an OpenCode variant is applied by a production launch, and the comment, field description, and spec must each state that OpenCode effort is refused at admission.

## Out of scope

- Making OpenCode effort requestable: that needs a launch surface that enumerates a model's variants.
- Changing admission, the OpenCode session adapter, or any test.
- User and developer documentation under `documentation/user-documentation/` and `documentation/developer-documentation/`, which is owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes. Then read `src/harness/delegation/opencode-session.ts`, `src/mcp/tools.ts`, `product/specs/harness.md` § Delegated child launch, and the corrected pull request description: each must state that an OpenCode effort is refused at admission because no host enumerates model variants, and the description must still say the model is applied through the private session and measured back. A description that still says the variant is applied and read back, or a document that implies an OpenCode effort can be requested, shows the edit is incomplete.
