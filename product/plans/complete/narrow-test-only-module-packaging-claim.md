# Narrow the test-only-module packaging claim

**Complexity: 1/10** — one spec sentence, no production code or new tests (p=1.58)

## Goal

The Test-only modules section of the testing spec claims a distributed install carries no test-only module and loads no helper that depends on the test runner. A clean server build contradicts that: three fixtures that import `vitest` from devDependencies are emitted into `dist/`. Narrow the claim so it describes only the shared MCP HTTP fixture the current change actually excludes, and name the three remaining test-support modules as still shipped. This keeps the spec truthful without renaming production-adjacent fixtures or changing runtime behavior.

## Requirements

1. The Test-only modules section states that a distributed install does not carry the shared HTTP fixture used by the MCP contract suites.
2. The section names the browser end-to-end server fixture, the harness browser-manager fixture, and the fake remote channel as modules that are still shipped.
3. The section states that those three still-shipped modules import the test runner, so loading one in an installed application requires the test runner to be present.
4. The section keeps the existing statement that suites may share a helper which checks a response's status, event-stream data, and JSON-RPC result before using the decoded value.
5. No source file, test, build configuration, or lint configuration changes.

## Design decisions

- Narrow the overbroad sentence rather than renaming the three fixtures: the smallest change that makes the spec true while staying in scope. The rename path touches three fixtures, eleven test imports, and two ESLint ignore lists for the same factual result.
- Describe the still-shipped fixtures by role, not by path, so the section remains a user-visible packaging statement rather than an implementation inventory.
- Keep the shared-helper sentence: it describes the MCP fixture's behavior, which the current change preserves.
- Leave the three fixtures and their importing suites untouched; they are the existing behavior the corrected spec now acknowledges.

## Preserved behavior

1. The MCP contract suites still share one in-process HTTP fixture that checks response status, SSE data, and JSON-RPC result. `src/mcp/catalog-resource.test.ts` exercises listings, snapshot reads, and the empty catalog through that helper and must keep passing.
2. The server build still emits the same module set. `npm run build:server` followed by a search of `dist/` for `vitest` imports must still find exactly the three fixtures named in the corrected spec, and no copy of the MCP fixture.
3. The suites that import the three fixtures still collect and pass with their existing assertions. `src/browser/e2e-server-launch.test.ts` must keep passing without import-path changes.

## Assumptions

1. `tsconfig.json:15` excludes `src/**/*.test.*`, so `src/mcp/http.test.fixture.ts` is skipped by the server compiler while the three differently named fixtures are included.
2. `vitest.config.ts:14` includes only `src/**/*.test.{ts,tsx}`, so a filename ending in `.fixture.ts` is not collected as a suite.
3. `src/browser/e2e-server-test-fixture.ts:1`, `src/harness/manager-browser-test-fixture.ts:1`, and `src/testing/fake-remote-channel.ts:1` each import `vi` from `vitest`, which is a devDependency, so an installed application that loads one of them needs the test runner.

## Existing functionality

1. `product/specs/testing.md:35-37` holds the Test-only modules section to be rewritten; its shared-helper sentence can be reused verbatim.
2. `product/plans/complete/keep-mcp-http-fixture-out-of-production-build.md` records the rename that produced `src/mcp/http.test.fixture.ts` and the build-exclusion rationale this correction preserves.
3. `product/backlog/pull-request.md:18` offers the narrowing remedy as the in-scope alternative to the wider rename.

## Implementation steps

1. Rewrite the three claim sentences in `product/specs/testing.md`'s Test-only modules section. State that a distributed install does not carry the shared HTTP fixture used by the MCP contract suites; name the browser end-to-end server fixture, the harness browser-manager fixture, and the fake remote channel as still shipped and requiring the test runner when loaded; keep the shared-helper sentence unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Remove the resolved entry from `product/backlog/pull-request.md`, restoring the exact comment-and-heading skeleton because it is the only entry. Promote this plan from `ready/` to `complete/`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation-only plan with no code changes, so it adds no test cases and changes no existing test. Verify the documents by reading them. The existing suites named in Preserved behavior stay green and their assertions are untouched.

## Out of scope

- Renaming `src/browser/e2e-server-test-fixture.ts`, `src/harness/manager-browser-test-fixture.ts`, or `src/testing/fake-remote-channel.ts`, and updating the eleven test imports that name them.
- Widening the ESLint ignores beyond the MCP fixture rename already on the branch.
- Changing `tsconfig.json`, `vitest.config.ts`, build scripts, or any runtime behavior.
- Editing user or developer documentation; `documentation/user-documentation/` and `documentation/developer-documentation/` are owned by `update-documentation.md`.
- Updating the pull request description: the entry asks for no description correction.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then read `product/specs/testing.md` and confirm the Test-only modules section makes only the three true claims, still contains the shared-helper sentence, and names no file paths. Run `npm run clean` and `npm run build:server`, then search `dist/` for `vitest`: it must list exactly `dist/browser/e2e-server-test-fixture.js`, `dist/harness/manager-browser-test-fixture.js`, and `dist/testing/fake-remote-channel.js`, with no `dist/mcp/http.test.fixture.js`. If any other vitest-importing module appears or one of the three is missing, the spec is still inaccurate. Confirm the fixtures' suites still collect by running `npm --silent run test:diff:server:quiet`.
