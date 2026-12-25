# Testing practices

## What to cover

Add tests for application behavior changes. Start from the requirement or spec and cover the normal case, relevant boundaries, and error paths. For a bug, reproduce the failure with a regression test where possible, then confirm the same test passes with the fix. If you write the test after the fix, show that it fails without the fix or explain which assertion the old behavior would violate.

**Do not add automated test coverage of files in the repository's `ai/` tree.** This includes playbooks, guidelines, personas, and templates. Do not assert their existence, wording, directives, or consistency with another file. Review changes to them by reading the affected files and following their references. Test the code that discovers, parses, or reads those files with synthetic inputs in an isolated fixture tree. The fixture can use the same `ai/` layout as a real project. A script in a [task module](task-modules.md#running-a-modules-script) is code, so this rule doesn't cover it: test it as you would one in `scripts/`.

Cover the local security boundary when adding ingress. Pin the existing authentication and Origin/Host rules, and the allow-list for served files where applicable. Tests of the boundary belong with the code that applies it.

## Writing and placing tests

- Use Vitest and follow the neighboring tests' setup and assertion style. Import `describe`, `it`, `expect`, and any other utilities you use from `vitest`.
- Colocate tests with the source. Use `.test.ts` or `.test.tsx` under `src/` and `web/src/`, and `.test.mjs` under `scripts/` and beside a task module's scripts. Move colocated tests with their source and update their import and mock paths during a namespace move.
- Meet the [Test standards](test-standards.md), which say what makes a test good, in every test you write or change.
- Follow [Imports and barrel files](imports-and-barrel-files.md) for test imports.
- Run the real code at the narrowest layer that can demonstrate the behavior. Test pure logic with direct calls, services with fakes at their I/O boundaries, hooks through their rendered lifecycle, and components through user interactions. Keep mocks small, and isolate and clean up filesystem, process, and application state.
- For a test-only coverage pass, identify each case by name, input, expected result, test file, and any function or value it needs to mock. Use a fresh coverage run to compare the target file's uncovered lines before and after. Follow the [coverage playbook](../tasks/hygiene/improve-test-coverage.md) for target selection, limits, and commands that need full output.

### Extension points and tab plugins

Ship a representative compatibility fixture and failure test with every new extension point. Keep fixtures from released API versions until those versions are formally removed. Exercise registration and a representative round trip for each supported version. Exercise version mismatch, contained activation failure, useful errors, and resource disposal at the host boundary. A regression in a supported frozen fixture is a breaking change.

For a new tab plugin, cover registration, activation, commands, intents, request rejection, failure, cleanup, and disposal on the server. Cover lazy loading, payload validation, rendering, intents, and failure on the client. Keep the schema-version test that reconciles client registry literals with the shared contract. If the client registry changes, rebuild and confirm each plugin's modules still ship in their own chunk. Run the affected tests and the frozen fixture suite.

## Planning and verifying changes

- In a plan's **Tests** section, name the test files and tie each scenario to a requirement. Use the **Preserved behavior** section to name a representative existing test for each behavior that must continue and state the regression it guards against. If no test pins a behavior that must continue, specify one in **Requirements**. For a documentation-only plan with no code changes, say so in **Tests** and verify the documents by reading them.
- Run `npm --silent run check:diff -- --quiet` during development. It selects lint, typecheck, and related tests for the changed paths. Run it after writing or adjusting tests. Read the original retained log when a quiet check fails. Use detailed output when a workflow needs to compare warnings, coverage, or other diagnostics. See the [check runner spec](../../product/specs/testing.md) for command details.
- `npm test` runs the server and client projects. The opt-in projects run on a suitable host with `npm run test:browser`, `npm run test:sandbox`, and `npm run test:unsandboxed`. Browser tests require Chromium. macOS Seatbelt tests require a host that permits `sandbox-exec`.
- For refactors and package updates, establish a green baseline and verify the tests still pass after the change. A changed default or error path in a dependency can affect application behavior without breaking existing tests. Identify affected spec promises and verify those paths directly.
- In a plan's **Verification** section, name `$janissary/scripts/run.mjs check-diff` followed by a concrete manual check. For application behavior, give the exact interaction or command, expected result, and visible failure. For documentation-only changes, name the files to read, the consistency to confirm, and what would show the edit is incomplete.

## Live verification

For a user-facing bug, run the reproduced scenario through a scratch instance of the fixed application whenever the environment supports it. Base expected outcomes on the spec or the settled requirement. Keep inputs reproducible. Record what you observed and why any check could not run. Use the [start](../tasks/workspace/start-application.md) and [stop](../tasks/workspace/stop-application.md) workflows for the scratch instance. The [sandboxed browser guide](sandbox-e2e-browser.md) owns connection details. When a test already runs under macOS Seatbelt, set `sandboxWorkspaces: false` in the scratch project to avoid attempting to apply a second Seatbelt profile.

For a dedicated [pull request test](../tasks/feature/test-pull-request.md) or [spec-based bug search](../tasks/research/find-bugs.md), use the workflow's selection, reporting, and teardown steps. Drive the product through the browser or CLI using scratch fixtures. Exercise reachable normal behavior, boundaries, and errors. Recheck a failure before filing it and report environmental blockers separately from application failures.
