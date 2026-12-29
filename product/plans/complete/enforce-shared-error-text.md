# Use the shared error text helper and reject inline copies
**Complexity: 6/10** — About 48 added lines across 11 files and 7 requirements (p=5.90)

## Goal

Give the server and web client one way to turn thrown values into text. A lint error should tell contributors which helper to use when they copy the expression.

## Requirements

1. “Replace each one” calls for all twelve production copies to use the shared helper.
2. “Delete `reasonOf`” and “use `hasErrorCode`” call for direct use of both helpers in MCP startup.
3. “Matches the conditional and points to the helper” requires an error naming `errorText` for the inline expression in both source trees.
4. “Outside tests” exempts test files from this diagnostic.
5. “Needs an exemption that keeps the re-export rule on” allows the helper to define the expression while retaining the server import restriction.
6. “Expressions with a fixed fallback” must pass this check.
7. “Could switch off the re-export rule” calls for preserving the existing server restrictions and their public entry point exceptions.

## Design decisions

- Match the conditional's structure with `no-restricted-syntax`, including the `instanceof Error` test, the message property and a single argument to `String`. Variable names vary across the twelve sites.
- Apply the selector to production TypeScript in both trees. List both sets of selectors together in the ordinary server scope because ESLint replaces rule options. Keep test lint last.
- Use the existing shared client alias and direct server imports. Keep the local formatting rules in place.

## Preserved behavior

1. An empty error message stays empty. “returns the empty message of an Error that carries none” guards against substituting a default.
2. A thrown object uses its string form. “stringifies a thrown object” guards against losing custom text.
3. Snapshot failures use the message when stderr is empty. “falls back to the error message when ffmpeg said nothing” guards against losing that detail.
4. Search reports a single trimmed line. “reduces a failure reason to one line with no stack” guards against leaking additional lines.
5. Provider failures keep their own wording. “distinguishes an absent CLI from other process errors” guards against treating a failed command as missing.
6. MCP startup creates and reuses private state. “persists the chosen port and token with mode 0600 and reuses them on the next start” guards against treating missing state as a fatal error.
7. Remote reads retain the typed path. “maps the far-side containment refusal to the path as typed” guards against exposing the translated path.
8. Cleanup warnings preserve the result. “preserves a completed result and aggregates warnings without changing output or status” guards against losing warnings.
9. The relay replays the same error. “settles a thrown roles listing read as an error and replays it without reading again” guards against repeating a failed read.
10. Server tests retain the re-export and determinism checks. “keeps the re-export ban in server tests beside the determinism rules” guards against replacing either set.

## Assumptions

1. The moved reader owns both expressions at `src/file/read/tab-read.ts:22` and `src/file/read/tab-read.ts:29` in `rejectionLine` and `oneWordRejectionLine`.
2. The provider result imports `firstLine` at `src/models/providers/result.ts:3`. Its body lives at `src/provider-attempts/error-text.ts:4`.
3. The host form uses a fixed fallback in `web/src/plugins/hosts/useHostSave.ts:34` with `Could not save host.`

## Existing functionality

1. Reuse `errorText` at `src/error-text.ts:1` and `hasErrorCode` at `src/error-text.ts:11`.
2. Follow the `@shared/error-text` import in `web/src/plugins/models/ModelsTab.tsx:4`.
3. Reuse `reexportSelectors` from `eslint.test-lint.mjs:16` and the existing test options at `eslint.test-lint.mjs:119`.
4. Use `lintText` with real paths as in `src/eslint-serve-web-boundary.test.ts:16`.

## Implementation steps

1. Replace the expressions in `src/plugins/video/snapshot.ts`, `src/plugins/search/scan.ts`, `src/agent/settle-run.ts`, `src/mcp/manager.ts`, `src/models/manager.ts`, `src/provider-attempts/error-text.ts`, `src/file/read/tab-read.ts`, `src/remote/mcp-relay.ts`, `web/src/plugins/diff/FileViewControl.tsx` and `web/src/plugins/agent-monitor/view.tsx`. Remove `reasonOf` and use `hasErrorCode` for missing state. Change only the first statement in each line formatter. Run `$janissary/scripts/run.mjs check-diff`.
2. Add the shared selector to the configuration in `eslint.config.mjs` and combine it with the applicable server rules. Extract the source syntax blocks into `eslint.source-syntax.mjs` because the combined configuration reaches 202 lines of code. Load the blocks before test lint. Run `$janissary/scripts/run.mjs check-diff`.
3. Exercise the rule in `src/eslint-error-text.test.ts`. Run `$janissary/scripts/run.mjs check-diff`.
4. Record the lint behavior in `product/specs/testing.md` and run `$janissary/scripts/run.mjs check-diff`.

## Tests

Use `src/eslint-error-text.test.ts` to check the diagnostic on a server expression and a client expression with a different variable name (3). Check both test trees (4), the helper and its re-export restriction (5), a fixed fallback and a direct helper call (6), and both restrictions on a regular server module alongside the public entry point exceptions (7). Run the existing message tests for the refactor (1, 2).

## Out of scope

Changes to message wording, punctuation, provider timeout handling or plugin capabilities.

## Verification

Run `$janissary/scripts/run.mjs check-diff` in quiet mode. Run `npm run lint:files -- src/error-text.ts web/src/plugins/hosts/useHostSave.ts` and check that neither gets an error about the helper. Search both production trees for the original conditional. A match outside the helper or a diagnostic on the fixed fallback signals a regression.
