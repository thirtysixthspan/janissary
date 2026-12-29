# Check runtime import cycles in the test suite
**Complexity: 3/10** — about 88 added lines, 3 requirements, 8 scenarios (p=4.69)

## Goal

Catch a new dependency loop during the server test run.

## Requirements

1. Read “the non-test sources” in both source trees and report every group of mutually dependent modules.
2. Skip “type-only imports” while keeping mixed imports with runtime bindings.
3. Require “no cycles in the repository” and detect a “planted cycle in a temporary directory”.

## Design decisions

- Parse static imports and re-exports with TypeScript. Resolve relative paths against the discovered source files.
- Use strongly connected components to report each group once, including self-imports.
- Replace the ineffective lint check with a server test and document its scope.

## Preserved behavior

None found

## Assumptions

1. vitest.config.ts:17 includes “scripts/**/*.test.mjs” in the server project.
2. eslint.config.mjs:141 enables “import-x/no-cycle” without detecting a deliberate cycle.

## Existing functionality

1. package.json:170 declares “typescript” for parsing source files.
2. src/commands/index.ts:104 uses “commands” from the server's relative JavaScript import paths.

## Implementation steps

1. Add scripts/import-cycles.mjs to collect runtime edges and return sorted module groups. Run $janissary/scripts/run.mjs check-diff.
2. Add scripts/import-cycles.test.mjs, remove the old rule and note in eslint.config.mjs, and document the test in ai/guidelines/imports-and-barrel-files.md and product/specs/testing.md. Run $janissary/scripts/run.mjs check-diff.

## Tests

1. In scripts/import-cycles.test.mjs assert an empty repository result and exact groups for a planted server cycle, a client cycle and a self-import.
2. Verify type-only declarations and specifiers create no edge, and a mixed import still forms a cycle.
3. Confirm the test scans both trees and detects the planted cycle independently of the repository result.

## Out of scope

Dynamic imports, package aliases and external dependencies.

## Verification

Run $janissary/scripts/run.mjs check-diff and npm run test:server -- scripts/import-cycles.test.mjs. The repository case must report no groups. A missing group in the fixture case signals a silent check.
