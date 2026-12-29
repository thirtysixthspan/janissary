# Share JSON validation across plugin tabs, settings and intent results
**Complexity: 1/10** — 2 production files, 1 shared rule and 5 existing test scenarios (p=3.44)

## Goal

Make the host use the same JSON check that the dedicated tests exercise. A change to the rule should reach every caller.

## Requirements

1. “Keep one copy of the check that a plugin value survives being turned into JSON.” A plugin value must receive the same JSON compatibility verdict in a tab payload, a settings object and an intent result.

## Design decisions

- Keep the import-free implementation in `src/plugins/json-compatible.ts` because both bodies match. Import it directly at each call site.
- Keep the five shared tests beside the function and the four tab validation tests beside `validateTabValue`. The shared tests already cover every assertion in the duplicate suite.

## Preserved behavior

1. Tab creation must reject a payload with an undefined property even when the plugin guard accepts it. `src/plugins/tab-value.test.ts` pins this in “refuses a payload with a property whose value is undefined”.
2. A blank title must still fail validation. `src/plugins/tab-value.test.ts` pins this in “refuses an empty title, which the tab strip would draw as nothing”.
3. An update may omit its title without clearing it. `src/plugins/update-tab.test.ts` pins this in “leaves the title alone when the factory returns none”.
4. A plugin guard can reject a JSON-compatible payload. `src/plugins/tab-value.test.ts` pins this in “refuses a payload the plugin own guard rejects”.
5. An update with a function in the payload must disable the plugin and close its tabs without throwing. `src/plugins/update-tab.test.ts` pins this in “disables the plugin and closes its tabs without throwing on a payload that is not JSON-compatible”.
6. Invalid settings must fail before a write. `src/plugins/context.test.ts` pins this in “treats settings that are not a plain JSON object as a plugin bug”.
7. Invalid intent results must disable the plugin. `src/plugins/intent.test.ts` pins this in “disables a plugin whose intent result cannot cross the JSON wire”.
8. A null intent result must reach the client with the plugin still active. `src/plugins/intent.test.ts` pins this in “accepts null as the answer of an intent with nothing to report”.

## Assumptions

1. `src/plugins/json-compatible.ts:7` and `src/plugins/tab-value.ts:8` define identical `isJsonCompatible` functions.
2. `src/plugins/context.ts:157` calls `validateTabValue` on creation and `src/plugins/update-tab-capability.ts:29` calls it on updates.
3. `src/plugins/requests.ts:77` checks `outcome.value` before returning an intent result.

## Existing functionality

1. Reuse the recursive walk at `src/plugins/json-compatible.ts:17` where `seen.delete(value)` allows a shared object to appear twice.
2. Keep the settings shape check in `src/plugins/tab-value.ts:21` where `isSettingsObject` requires an object and excludes arrays.

## Implementation steps

1. Recheck both function bodies. Remove the duplicate export from `src/plugins/tab-value.ts` and import `isJsonCompatible` from `./json-compatible.js` there and in `src/plugins/requests.ts`. Revise the opening comment to describe title and payload validation. Redirect the imports in `src/plugins/diff/activate.test.ts` and `src/plugins/search/activate.test.ts` to `../json-compatible.js`. Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`.
2. Compare the five cases in `src/plugins/tab-value.test.ts` with `src/plugins/json-compatible.test.ts`. Remove the duplicate suite and its introductory comment and import. Keep all four `validateTabValue` cases. Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`.

## Tests

For requirement 1, retain the cases in `src/plugins/json-compatible.test.ts` for nested JSON, non-finite numbers, unsupported values, cycles and repeated references. Run the preserved cases above and the activation suites in `src/plugins/diff/activate.test.ts` and `src/plugins/search/activate.test.ts` to check published payloads. Run `src/plugins/teardown.test.ts` to check cleanup on refusal. The existing assertions cover the refactor.

## Out of scope

Changes to the accepted value set, plugin API, error messages or settings format.

## Verification

Run `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet`. Run `rg -n 'function isJsonCompatible|import .*isJsonCompatible' src/plugins` and confirm one definition in `json-compatible.ts` and direct imports from that module. A second definition or an import from `tab-value.js` signals an incomplete change. Check the payload and settings rules in `product/specs/tab-plugins.md` against the retained tests.
