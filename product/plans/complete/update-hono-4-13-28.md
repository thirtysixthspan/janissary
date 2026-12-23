# fix(deps): update hono to resolve GHSA-fchq-xxfc-3c5m

**Complexity: 1/10** — one lockfile entry changed, 3 requirements, 1 test scenario (p=3.41)

## Goal

`npm audit` reports `hono` 4.13.17 as vulnerable to GHSA-fchq-xxfc-3c5m (low severity, `<4.13.26`): the AWS Lambda adapters put the `Host` header into the request URL without a check. Janissary doesn't load those adapters, so the issue isn't reachable here, but the finding fails `npm run security:deps`. Move the locked `hono` to a fixed 4.x release with no user-visible behavior change.

## Requirements

1. `npm audit --omit=dev` reports no `hono` advisory. From the issue: "hono <4.13.26".
2. Every `hono` entry in `package-lock.json` is at least 4.13.26, and a test fails if an older one returns. From the issue: "hono <4.13.26".
3. No package other than `hono` changes version in `package-lock.json`. From the issue, which names only `node_modules/hono`.

## Design decisions

- **Target 4.13.28, not the first fixed release.** 4.13.26 fixes the reported advisory. 4.13.27 and 4.13.28 are security-only releases, and 4.13.28 also corrects a quadratic-time `validator()` check that 4.13.27 introduced. It was published the day this plan was written, so its tarball was compared with 4.13.27: the changes match the release notes, and it adds no dependency or install script.
- **Stay on 4.x.** The MCP packages declare `^4.11.4`, so 5.x would install a second copy (see Assumptions 1).
- **Change the lockfile only.** `hono` is transitive and its parents' ranges already admit the fixed release. This follows the `cross-spawn` decision in `product/plans/complete/fix-npm-audit-vulnerabilities.md`.
- **Test the locked version, not the exploit.** The affected adapters are never loaded (see Assumptions 2), so a payload test would exercise only the dependency.

## Preserved behavior

1. The MCP HTTP listener, whose Node adapter comes from `@hono/node-server`, still serves authenticated tool calls. A regression would leave harnesses unable to reach Janissary's tools. Pinned by `src/mcp/manager-http.test.ts` — `opens a file for a verified scoped bearer and returns the exact confirmation`.
2. The listener still streams resource updates. A regression would leave subscribers with a stale catalog. Pinned by `src/mcp/manager-http.test.ts` — `streams catalog resource updates from the running local listener`.
3. The MCP endpoint still refuses unauthenticated requests. A regression would expose local tools. Pinned by `src/mcp/listener.test.ts` — `answers 401 for an unauthenticated /mcp request without reaching the MCP handler`.

## Assumptions

1. `hono` is transitive and locked once: `package-lock.json:6593` (`"node_modules/hono"`), required as `^4.11.4` by `@modelcontextprotocol/node` and `@modelcontextprotocol/sdk`, and as a peer by `@hono/node-server`.
2. The only runtime path to `hono` from Janissary source is `src/mcp/listener.ts:2` (`import { toNodeHandler } from '@modelcontextprotocol/node'`), which uses the Node adapter rather than `hono/aws-lambda` or `hono/lambda-edge`.
3. `check-malicious-package hono@4.13.28` exits 0.

## Existing functionality

1. `src/dependency-versions.test.ts:27` (`expectAtLeast`) asserts a minimum version for every lockfile entry of a package and fails when the package is absent.

## Implementation steps

1. In `src/dependency-versions.test.ts`, add a `hono` case with a minimum of 4.13.26, next to the existing cases. Confirm it fails against the 4.13.17 lockfile.
2. Run `npm update hono --ignore-scripts`, confirm the lockfile records 4.13.28 and no other version moved, then run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/dependency-versions.test.ts` — new case for Requirement 2: every locked `hono` is at least 4.13.26. It fails on 4.13.17.
- `src/mcp/` — existing tests, unchanged, run against the updated package for the preserved behavior.

## Out of scope

- The `parse5`, `semver`, and `vite` advisories that a full `npm audit` also reports. The issue names only `hono`, and those three are absent from the production audit.
- Moving to `hono` 5.x or updating the MCP packages.
- Specs, help, and user documentation. No described behavior changes.

## Verification

1. `$janissary/scripts/run.mjs check-diff` passes.
2. `npm audit --omit=dev` reports `found 0 vulnerabilities`, and `npm ls hono` shows only 4.13.28. A remaining `hono` advisory or a second version means the update is incomplete.
