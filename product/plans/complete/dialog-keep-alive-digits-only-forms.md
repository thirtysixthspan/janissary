# Disable Create for keep-alive forms only the digits-only parser refuses

**Complexity: 1/10** — 0 production lines added, 0 production files edited, 3 requirements, 3 scenarios (p=3.07)

## Goal

Close the pull-request backlog entry "The dialog's invalid keep-alive values miss the forms that distinguish digits-only parsing from Number parsing" on PR 2725. The dialog test that checks refused keep-alive values disables Create for `0`, `-5`, `2.5`, and `5m`, but every one of those is also refused when the value is parsed with `Number(...)` and passed to the shared setting check, so that test would still pass against a `Number`-parsing dialog. This plan adds the three digits-only refusals that `Number` accepts — `1e2`, `+5`, and `5.0` — to the same dialog test, so a `Number`-parsing replacement for the dialog's parser fails. No production behavior changes.

## Requirements

1. Entering `1e2` in the **Keep-alive (minutes)** field disables **Create**: `Number('1e2')` is 100, a whole number of minutes, but the digits-only parser refuses the exponent form the harness command would refuse.
2. Entering `+5` in the **Keep-alive (minutes)** field disables **Create**: `Number('+5')` is 5, but the digits-only parser refuses the signed form.
3. Entering `5.0` in the **Keep-alive (minutes)** field disables **Create**: `Number('5.0')` is 5, but the digits-only parser refuses the decimal-integer form.

## Design decisions

- Extend the existing invalid-value loop in `web/src/harness/HarnessLaunchDialog.test.tsx` with `1e2`, `+5`, and `5.0` beside the current `0`, `-5`, `2.5`, and `5m`, rather than adding a separate test case. The existing test already asserts that each refused value disables Create, that no message appears beside the fields, that Return does not submit, and that an equal limit re-enables Create, so the loop is the one place these forms belong.
- Change no production file. `keepAliveValid` already reads both fields through the shared `readKeepAliveMinutes`, and `checkKeepAliveSetting` already applies the range and whole-minutes rules, so the missing coverage is the only defect this entry names.
- Change no spec or help page: `product/specs/harness.md` already states that minutes are read digits-only and that a value the `harness` command would refuse disables Create in the dialog, and no command, flag, or key binding changes.

## Preserved behavior

1. The values already looping in the dialog test — zero, a negative, a fraction, and trailing text — still disable Create, and an equal limit still enables it. Pinned by `web/src/harness/HarnessLaunchDialog.test.tsx` "disables Create with no message beside the fields for refused keep-alive values, and an equal limit enables it", which must keep passing — the regression it guards against is the added forms replacing, rather than joining, the existing refused-value and equal-limit pins.
2. The shared reader still refuses every form in this plan's loop, including the three new ones. Pinned by `src/harness/keep-alive-setting.test.ts` "refuses the typed value %j", which must keep passing.
3. A typed interval still builds and submits the keep-alive flags, and a role launch carries both values. Pinned by `web/src/harness/HarnessLaunchDialog.test.tsx` "keeps both keep-alive fields enabled with their values through a role choice and submits the role command with both flags", which must keep passing.

## Assumptions

1. The current loop is as the entry describes: `web/src/harness/HarnessLaunchDialog.test.tsx:807` `for (const value of ['0', '-5', '2.5', '5m']) {`.
2. The dialog validates through the shared digits-only reader and the shared setting check: `web/src/harness/harness-launch-selection.ts:45` `const minutes = interval === '' ? undefined : readKeepAliveMinutes(interval);` feeding `checkKeepAliveSetting` at `web/src/harness/harness-launch-selection.ts:48`.
3. The shared reader refuses the three added forms: `src/harness/keep-alive-setting.ts:42` comments that `'5m', '1e2', '+5', '-5', '5.0', '0'` fail, and `src/harness/keep-alive-setting.test.ts:58` lists `'1e2', '+5', '5.0'` among the refused typed values.
4. The spec already promises this behavior: `product/specs/harness.md:36` states whole minutes are `read digits-only`, and `product/specs/harness.md:142` states that while either field holds a value the `harness` command would refuse, **Create** is disabled with no message beside the fields.
5. Trusted feature-map notes for this scope were verified at their evidence commits with `git --literal-pathspecs grep -F`: `feature-map location harness dialog keep-alive-fields` (id 70) at `6f64bc60b3cc68b742262957efa99925ef71c020` for `keepAliveValid` in `web/src/harness/harness-launch-selection.ts` and its use in `web/src/harness/HarnessLaunchDialog.tsx`; `feature-map spec harness dialog keep-alive-fields` (id 71) at the same SHA for the dialog paragraph in `product/specs/harness.md`; and `feature-map location harness keep-alive-setting` (id 14) at `94e0a1451e2139eef9c877e8190f77377ca042ed` for `readKeepAliveMinutes` in `src/harness/keep-alive-setting.ts`. Notes whose producer or plan did not match, or whose references fall outside this fix's scope, were skipped.

## Existing functionality

1. `keepAliveValid` in `web/src/harness/harness-launch-selection.ts:42` is the dialog's only keep-alive gate, joining `canCreate` in `web/src/harness/HarnessLaunchDialog.tsx`, so entering values in the dialog exercises the composed digits-only parsing and setting check the entry is about.
2. `readKeepAliveMinutes` in `src/harness/keep-alive-setting.ts:45` is the shared digits-only reader over `positiveInteger`, already refused-listed in `src/harness/keep-alive-setting.test.ts:58`, so the dialog test reuses those settled refusals instead of inventing new ones.
3. The loop-and-assert shape in the named dialog test at `web/src/harness/HarnessLaunchDialog.test.tsx:802` already covers the no-message and Return assertions around the loop, so extending its value list covers the new forms with the same observable assertions.

## Implementation steps

1. In `web/src/harness/HarnessLaunchDialog.test.tsx`, extend the invalid interval loop in "disables Create with no message beside the fields for refused keep-alive values, and an equal limit enables it" to include `1e2`, `+5`, and `5.0` alongside the existing values. Run `npm --silent run check:diff -- --quiet` after the edit.
2. Confirm no production file, other test file, spec, or help page changed, since the spec already states the digits-only and dialog refusal behavior and no command, flag, or binding changes. Run `npm --silent run check:diff -- --quiet` again before promoting the plan.

## Tests

- `web/src/harness/HarnessLaunchDialog.test.tsx`: the existing test "disables Create with no message beside the fields for refused keep-alive values, and an equal limit enables it" gains `1e2`, `+5`, and `5.0` in its interval loop (requirements 1–3). Each form is accepted as a whole, in-range number by `Number(...)` yet refused by the digits-only reader, so a `Number`-parsing `keepAliveValid` would enable Create for them and fail these assertions, while the previous values (`0`, `-5`, `2.5`, `5m`) are refused under either parsing and cannot catch that substitution.
- Preserved behavior stays pinned by the existing cases named in that section: the same dialog test's equal-limit step, the shared reader's refused-value list, and the role-choice submission case.

## Out of scope

- Any production change to `keepAliveValid`, `readKeepAliveMinutes`, or `checkKeepAliveSetting`; current code already refuses these forms and this entry is a coverage finding.
- Entering the three forms in the limit field or anywhere else in the dialog; both fields go through the same `readKeepAliveMinutes` call shape in `keepAliveValid`, and the entry names the interval loop.
- Spec or help text changes; no command, flag, binding, or user-visible behavior changes, and the spec already states the digits-only reading and the dialog refusal.
- `documentation/user-documentation/` and `documentation/developer-documentation/` edits, which `update-documentation.md` owns.

## Verification

1. Run `npm --silent run check:diff -- --quiet` after the implementation step. It must pass, including `web/src/harness/HarnessLaunchDialog.test.tsx`.
2. Mutation check, not committed: temporarily replace the `readKeepAliveMinutes` calls in `keepAliveValid` (`web/src/harness/harness-launch-selection.ts`) with `Number(...)` parsing passed to `checkKeepAliveSetting`, and run the dialog tests; the extended test must fail exactly on the `1e2`, `+5`, and `5.0` steps. Restore the production file byte-for-byte and re-run to green. A test that still passes under that mutation is a failure.
3. Reading check: confirm the final diff touches only `web/src/harness/HarnessLaunchDialog.test.tsx`, this plan's move to `complete/`, and the removal of the resolved backlog entry. Any other file is a failure.
