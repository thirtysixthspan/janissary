# Parse serve invocations and port options

**Complexity: 3/10** — ~105 added lines, 2 requirements and 19 test scenarios (p=4.81)

## Goal

Define the plugin-owned command grammar before exposing it in the command registry.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: None.

## Requirements

1. Accept only whole port numbers in range and produce the settled invalid-port text (18).
2. Recognize all grammar forms and return the settled usage result for malformed input (45).

Source requirements: 18, 45. The source plan is authoritative for quoted acceptance wording.

## Design decisions

- Parse the stripped argument supplied by the plugin host. Recognize list, stop by directory or URL, stop all, and a path with one optional `--port` followed by its value. Recognize bare lowercase `list`, `stop`, and `all` only in their grammar positions. Quoted reserved words are paths. Accept one path token using the existing quote rules for whitespace. Classify stop targets with `carriesUrlScheme` so names such as `notes:v2` remain paths. Preserve the target text for diagnostics.
- Require digits and a whole port in 1024–65535. Missing flag values, duplicate flags, unknown options, empty input and malformed quoting return the usage line. An invalid supplied port returns `serve: invalid port <n>`. A present signed, fractional, exponent or overflow value is invalid even when Number would coerce it. Treat a second flag in place of the port value as malformed usage.

## Preserved behavior

None found

## Assumptions

1. `src/plugins/sibling.ts:10` `runPluginCommand` sends the invoked name separately.

## Existing functionality

1. `src/commands/parse-tab.ts:32` `readWords` returns decoded values, raw token offsets, and a malformed flag from the shared quote parser.
2. `src/commands/open.ts:14` `carriesUrlScheme` distinguishes URL syntax from colon-containing file names.

## Implementation steps

1. Expose the two existing pure helpers additively through `src/plugins/api.ts` and move `TabPluginDeclaration` into `src/plugins/api-declaration.ts`, re-exported through the same public entry. Add pure `src/plugins/servers/parse.ts` exporting `parseServeArgument`. Return `start` with `path` and optional `fixedPort`, `stop` with a typed `path`, `url` or `all` target, `list`, or `error` with its exact transcript message. Import both pure helpers through `../api.js`. Move the declaration's dependency-only type imports with it and retain its existing public name. Leave the parser unregistered until its executor and catalog entries land. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## UI design

1. Reserve the usage line `Usage: serve <path> [--port <n>] | serve stop <path|url|all> | serve list` for bare or malformed input. Keep invalid numeric errors in the issuing transcript once the parser is wired.

## Tests

`src/plugins/servers/parse.test.ts` covers each form, quoted and escaped targets, tabs, colon-containing paths, both port endpoints, malformed or missing flag values, numeric syntax rejection, duplicate and misplaced flags, and extra stop or list arguments. Command-name stripping belongs to checkpoint 8. Keep `src/plugins/api-contract.test.ts` and frozen `fixture-v1` and `fixture-v2` suites passing after the declaration extraction.

## Out of scope

Filesystem resolution, execution, live completion, and catalog registration belong to later subplans.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read each grammar alternative against the parser matrix. `serve stop "all"` is an exact path stop and `serve reports --port 1023` yields the numeric refusal.
