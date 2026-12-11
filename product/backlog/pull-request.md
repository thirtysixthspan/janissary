<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request






* Handle the cached agent-lint lint run, which rests on an ESLint and file-entry-cache combination outside the linter's declared dependency range.

Existing Issue: The agent-lint lockfile resolves an ESLint release that declares a file-entry-cache 11.x dependency range, while the new overrides force file-entry-cache 8.0.0, flat-cache 4.0.1 and keyv 4.5.4 under it, and the added regression tests pin the cache versions and ignore behaviour without ever exercising a cached lint pass with the package's own ESLint. Severity: 5/10

Existing Risk: 5/10 - A contributor who runs the package lint with caching enabled, the verification path this override relies on, can hit a cache API or format failure from the unsupported major-version combination, and a later caret-range lockfile update can silently preserve the mismatch because nothing pins the resolved ESLint version to one whose declared range the override satisfies.

Proposal Risk: 2/10 - Pinning the package ESLint to the root-locked release makes the override satisfy the declared range exactly as the root install already proves, while the package gives up the newer ESLint fixes between those releases and still rides on the older cache releases the root pins.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2522 "align agent-lint ESLint with the overridden file-entry-cache version". Pin eslint in agent-lint/package.json to the exact version locked for the root package in package-lock.json (10.7.0 today, gate that exact version with the supply-chain check in AGENTS.md before installing), regenerate agent-lint/package-lock.json by installing agent-lint/package.json on its own, and extend scripts/agent-lint-dependencies.test.mjs to assert the agent lockfile's resolved eslint version equals the root lockfile's resolved eslint version so a future caret-range drift fails the root suite. Confirm the regenerated agent lockfile still holds no compromised-cache family package and no exact known-malicious version and still resolves file-entry-cache, flat-cache and keyv at the mirrored override versions, then verify with the package's own typecheck and lint scripts plus one cached lint pass inside agent-lint so the overridden file-entry-cache actually runs, and run the diff-scoped root checks that execute the extended scripts test. Leave the mirrored overrides block, agent-lint/eslint.config.mjs and both spec sections as they stand, and leave the root package.json and root package-lock.json untouched.
