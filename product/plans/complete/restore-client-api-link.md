# Restore the tab plugin guide’s client API link
**Complexity: 1/10** — 0 production files, 1 requirement and 1 verification scenario (p=2.32)

## Goal

Make the client API reachable from the tab plugin guide so the broken link stops failing agent lint on master.

## Requirements

1. “Resolve current agnet-lint failure on master” means the published client API link must open the module that exports the client capabilities.

## Design decisions

- Use the existing client module as the link target, following [assumption 1](#assumptions).

## Preserved behavior

None found

## Assumptions

1. `web/src/plugins/api.ts:223` exports `TabPluginClientCapabilities`.

## Existing functionality

1. `agent-lint/src/rules/broken-relative-link/rule.ts:108` registers `broken-relative-link` for checking the corrected destination.

## Implementation steps

1. Correct the “published client API” destination in `ai/guidelines/plugins-tabs.md`. Run `$janissary/scripts/run.mjs check-diff`.
2. Record the client API link in the canonical instructions section of `product/specs/agent-guidance.md`. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

This documentation-only fix uses the existing lint command for requirement 1. Read the guide and spec together and follow the link to the capability type.

## Out of scope

Plugin behavior, lint rules and unrelated warnings.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm run lint:agents`. Expect exit zero. Resolve the link from the guide and check that the target exports `TabPluginClientCapabilities`. A missing file or a server-only export indicates a broken reference.
