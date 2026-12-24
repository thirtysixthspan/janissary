# Import the shared record guard and positive-integer parser in keep-alive setting
**Complexity: 3/10** — ~6 added lines, 1 production file, 6 requirements, 8 scenarios (p=4.48)

## Goal

Remove the two duplicated helpers from `src/harness/keep-alive-setting.ts` so a change to the shared record-shape rule or the shared digits-only positive-integer rule lands in one place. The harness keep-alive flags keep their exact command-visible behavior; only the reader's discarded-on-arrival `0` result aligns with the shared parser.

## Requirements

1. `src/harness/keep-alive-setting.ts` imports `isRecord` from `src/value-guards.ts` and carries no local record-guard copy.
2. `readKeepAliveMinutes` delegates its digits-only, safe-integer, at-least-1 parsing to `positiveInteger` from `src/positive-integer.ts`, carrying no local regex or `Number` parsing copy.
3. Surrounding whitespace is still trimmed before parsing, so typed dialog text reads as it does today.
4. `readKeepAliveMinutes('0')` and all-zero digit text return `undefined` instead of `0`, matching `positiveInteger`.
5. The `--keep-alive` and `--keep-alive-limit` command refusals are unchanged for zero, bad, and valid values in both the harness-name and `--role` forms.
6. `isKeepAliveSetting` accepts and refuses exactly the values it does today.

## Design decisions

- Import both helpers directly from their defining files with `.js` NodeNext specifiers, per the imports guideline; no barrel or re-export is added.
- Keep the trim as a thin adapter in `readKeepAliveMinutes`: command tokens carry no whitespace, but the reader's contract for typed text (the planned launch-dialog fields) includes surrounding-whitespace trimming, and that is input adaptation rather than a re-implementation of the parser.
- Accept the `0` change at the reader level because its only production call site maps an undefined reader result to the bad value `0` before the shared check, so the command outcome is identical either way.

## Preserved behavior

1. Valid flag pairs still parse to the same setting, and a flag pair with equal interval and limit is still accepted; the regression that must never occur is a valid `--keep-alive 5 --keep-alive-limit 30` being refused after the import swap, pinned by `parses both flags in any clause order and either letter case` in `src/harness/command-parse.test.ts`.
2. A zero interval or limit is still refused with its whole-minutes sentence; the regression that must never occur is `0` becoming accepted or producing the limit-without-interval sentence in the harness-name form, pinned by `refuses a bad interval with its sentence, reading values digits-only` in `src/harness/command-parse.test.ts`.
3. The four-rule check ordering is unchanged, including a bad limit alone reporting the bad-limit refusal; pinned by `refuses a valid limit alone as limit-without-interval, and a bad limit alone as bad-limit` in `src/harness/keep-alive-setting.test.ts`.
4. `isKeepAliveSetting` still accepts a setting with an extra key and refuses null, arrays, and malformed minutes or limit values; pinned by `accepts a setting with and without a limit, and one carrying an extra key` and `refuses the malformed setting %j` in `src/harness/keep-alive-setting.test.ts`.

## Assumptions

1. `src/harness/keep-alive-setting.ts:45` `function isRecord(value: unknown): value is Record<string, unknown>` is byte-identical in behavior to `src/value-guards.ts:11` `export function isRecord(value: unknown): value is Record<string, unknown>`, so swapping it cannot change the guard.
2. `src/harness/command-parse.ts:77` `readKeepAliveMinutes(interval) ?? 0` means a reader result of `undefined` and a reader result of `0` reach `checkKeepAliveSetting` identically, so requirement 4 cannot change any command outcome.
3. `src/harness/command-parse.ts:289` `left.split(/\s+/)` means command tokens never carry surrounding whitespace, so the reader's trim is inert at its only production call site.
4. `src/positive-integer.ts:1` `export function positiveInteger(value: string | undefined): number | undefined` has no imports, and `src/value-guards.ts:25` is documented in-module as browser-graph safe with `web/src/plugins/api.ts:161` already re-exporting `isRecord` from `@shared/value-guards`, so importing both keeps the keep-alive module safe for the `@shared/harness/keep-alive-setting` client import.
5. No other production caller of `readKeepAliveMinutes` exists besides `readKeepAliveFlag` in `src/harness/command-parse.ts:77`, so no other surface observes the `0` change.

## Existing functionality

1. The shared record guard at `src/value-guards.ts:11` `export function isRecord` — reused directly by `isKeepAliveSetting`.
2. The shared digits-only parser at `src/positive-integer.ts:1` `export function positiveInteger` — reused by `readKeepAliveMinutes` after trimming, as the file and web command parsers already reuse it.
3. The bad-value mapping at `src/harness/command-parse.ts:77` `readKeepAliveMinutes(interval) ?? 0` — kept unchanged, carrying requirement 4's safety.

## Implementation steps

In `src/harness/keep-alive-setting.ts`, import `isRecord` from `../value-guards.js` and `positiveInteger` from `../positive-integer.js`, delete the local `isRecord`, and rewrite `readKeepAliveMinutes` as the trim plus the shared parser, noting in its comment that zero text now refuses through the shared parser. Update the module header comment, which today claims no imports, to describe the two pure shared helpers instead. No other production file changes: `src/harness/command-parse.ts` keeps calling `readKeepAliveMinutes` and mapping undefined to `0` exactly as today. Each step keeps the tree green under `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/harness/keep-alive-setting.test.ts`, under `readKeepAliveMinutes`: drop the `expect(readKeepAliveMinutes('0')).toBe(0)` assertion from the accepting case, and add `'0'` and `'00'` to the parameterized `refuses the typed value %j` list so the new shared-parser refusal is pinned at the reader level (requirement 4). The existing plain-digits, leading-zero, surrounding-whitespace, malformed-text, and past-safe-integer cases stay as the preserved-behavior pins, and the existing `src/harness/command-parse.test.ts` keep-alive suite pins requirement 5 unchanged, including zero interval and zero limit refusals in both forms.

## Out of scope

- Any change to `checkKeepAliveSetting`'s rules or ordering, to `isKeepAliveSetting`'s accepted shape beyond the guard import, or to the command parser's refusals.
- The other two entries in `product/backlog/pull-request.md`, which stay for later repairs.
- Any spec or help wording change: the command-visible behavior in `product/specs/harness.md` is unchanged, so no spec text moves.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, which must pass lint, typecheck, and the `keep-alive-setting` and `command-parse` suites. Then confirm by reading the diff that `src/harness/keep-alive-setting.ts` contains no local `isRecord` definition and no digits regex, and that `--keep-alive 0` still refuses through the existing command-parse test.
