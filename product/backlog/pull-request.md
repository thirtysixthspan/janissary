<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Handle the test-only modules the server build still emits despite the new no-test-only-module spec claim.

Existing Issue: The new Test-only modules section of product/specs/testing.md says a distributed install carries no module that exists only to support tests and loads no helper that depends on the test runner, while the server build still emits three modules that import vitest from devDependencies: src/browser/e2e-server-test-fixture.ts, src/harness/manager-browser-test-fixture.ts, and src/testing/fake-remote-channel.ts. Severity: 5/10

Existing Risk: 4/10 - A reader trusts the stated packaging invariant, stops auditing the remaining fixtures, and a production install keeps carrying dead modules that import a dev-only dependency and fail if any code path loads them.

Proposal Risk: 1/10 - Giving those modules build-excluded names or narrowing the claim leaves runtime behavior and the existing suite assertions untouched, with the suites that import them covering any import-path mistake.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2461 "align the test-only-module packaging claim with the modules the server build still emits". Decide which statement in product/specs/testing.md's Test-only modules section should hold. To make the claim true, give src/browser/e2e-server-test-fixture.ts, src/harness/manager-browser-test-fixture.ts, and src/testing/fake-remote-channel.ts a .test. filename segment that tsconfig.json excludes while keeping the ending outside the Vitest include glob, following src/mcp/http.test.fixture.ts, then update every test import that names them: src/browser/e2e-server-launch.test.ts, src/browser/e2e-server-lifecycle.test.ts, src/browser/e2e-server-lazy.test.ts, src/remote/serve-processes-browser-lazy.test.ts, src/harness/manager-browser.test.ts, src/harness/manager-browser-remote.test.ts, src/file-stat/tab-stat.test.ts, src/file-head-tail/tab-head-tail.test.ts, src/file-exists/tab-exists.test.ts, src/file-list/tab-list.test.ts, and src/commands/file.test.ts. Extend the ESLint ignores in the type-aware and complexity blocks that this change already widened for the MCP fixture so the renamed modules are treated the same way. If widening the rename is out of scope, narrow the spec sentence instead so it describes only the MCP fixture this change excludes and names the remaining test-only modules as still shipped. Verify that a clean server build emits no module importing vitest and that the listed suites still pass with their existing assertions; an import-path mistake would fail collection, so no silent regression is expected.
