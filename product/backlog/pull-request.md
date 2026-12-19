<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Add the plan-promised static-delivery scratch fixtures for module re-export validation.

Existing Issue: The plan's Tests section promises the static-delivery tests cover static imports and re-exports anywhere, but `scripts/demo-yusuf.test.mjs` has no scratch fixture that adds `export * from` or `export { ... } from` to a remote or missing target or rejects an export declaration in a classic script, so the re-export and classic-export branches in `validateDelivery` and `connectScriptSource` are never proven to reject bad module syntax. Severity: 3/10

Existing Risk: 3/10 - A regression that stops validating re-exports or classic export declarations still passes the offline suite, allowing a future page module to pull a remote or missing re-export target past the delivery check.

Proposal Risk: 1/10 - Adding the focused scratch fixtures proves the existing validator branches without changing page or validator behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2655 "add static-delivery test fixtures for module re-exports and classic exports". In the `Yusuf demo static delivery` block of `scripts/demo-yusuf.test.mjs`, add scratch-copy tests that write `export * from 'https://example.com/x.js';`, `export { x } from './missing.js';`, and a re-export placed after another statement on the same line into `main.js` and assert the existing external-target and missing-target delivery errors, plus a classic script resource containing an `export` declaration that asserts the classic-export rejection; keep the shipped static-delivery and extension tests untouched. Verify with `npm run test:server -- scripts/demo-yusuf.test.mjs` that the new fixtures fail if the re-export or classic-export checks are removed and pass with the current implementation.
