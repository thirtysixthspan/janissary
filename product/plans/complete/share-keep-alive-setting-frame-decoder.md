# Share the keep-alive setting decoder across the remote frame families

**Complexity: 3/10** — ~12 production lines added, 4 files edited, 3 requirements, 9 scenarios (p=4.67)

## Goal

Remove the three verbatim copies of the keep-alive setting decoder from the remote frame families and live it once with the shared decoder helpers, so a change to the setting's accepted or rebuilt shape is made in one place and every frame family refuses or rebuilds a setting the same way. This is a pure refactor with no behavior change, resolving the first entry in `product/backlog/pull-request.md` on PR 2725.

## Requirements

1. Exactly one `decodeKeepAliveSetting` exists, exported from `src/remote/frame/decode-shared.ts`, and the child-created, spawn, and session-state decoders all call it.
2. The shared decoder's behavior is the copies' behavior unchanged: an absent value stays absent, a value failing `isKeepAliveSetting` is refused, and a valid value is rebuilt as a fresh object holding `minutes` and, only when present, `limitMinutes`.
3. Each frame family keeps refusing the whole frame for a malformed setting and keeps omitting the `keepAlive` key when no setting was sent.

## Design decisions

- Move the function verbatim to `src/remote/frame/decode-shared.ts`, whose header already names it the one place the value-shape predicates every frame decoder is built from, and import it back into `src/remote/frame/decode-child.ts`, `src/remote/frame/decode-lifecycle.ts`, and `src/remote/frame/decode-sessions.ts` alongside their existing shared imports.
- `decode-shared.ts` imports `isKeepAliveSetting` and the `KeepAliveSetting` type from `src/harness/keep-alive-setting.js`; the family modules stop importing the guard, and the lifecycle and sessions modules drop the type import once their copies go, while the child module keeps the type for its `child-created` frame field.
- Change no production behavior, spec, or help page: `product/specs/remote-server.md` already states that a malformed setting makes the whole frame malformed and that a valid setting holds a whole-number interval and limit, and no command, flag, or key binding changes.

## Preserved behavior

1. A child-created frame carrying a keep-alive setting with a limit round-trips and the decoded setting is a fresh object, not the sent one. Pinned by `src/remote/protocol.test.ts` "round-trips a child-created frame carrying the keep-alive setting", which must keep passing.
2. A spawn frame carrying a setting with a limit, and one carrying a bare setting with no limit, both round-trip, the bare one with no `limitMinutes` key, and a spawn frame with no setting decodes with no `keepAlive` key. Pinned by `src/remote/protocol.test.ts` "round-trips a spawn frame carrying the keep-alive setting", "round-trips a spawn frame carrying a keep-alive setting with no limit", and "decodes a spawn frame carrying no keep-alive setting with no keepAlive key", which must keep passing.
3. A session-state process carrying a setting with a limit round-trips with a fresh setting object. Pinned by `src/remote/protocol.test.ts` "round-trips a process carrying the keep-alive setting", which must keep passing.
4. A malformed setting refuses the whole frame in each family: a child-created frame with a text interval, a spawn frame with a limit shorter than the interval or a non-object setting, and a session-state answer with one malformed entry. Pinned by `src/remote/protocol.test.ts` "refuses child-created with a malformed keep-alive setting as a malformed frame", "refuses spawn with a malformed keep-alive setting as a malformed frame", "refuses spawn with a non-object keep-alive setting as a malformed frame", and "refuses the whole answer when one entry carries a malformed keep-alive setting", which must keep passing — the regression each guards against is one family silently accepting a shape the others refuse, or rebuilding a different shape, because its copy drifted.

## Assumptions

1. The decoder exists identically in three modules: `src/remote/frame/decode-child.ts:46` `function decodeKeepAliveSetting(value: unknown): KeepAliveSetting | undefined | false {`, `src/remote/frame/decode-lifecycle.ts:35` with the same signature, and `src/remote/frame/decode-sessions.ts:12` with the same signature.
2. The shared module is the stated home for these helpers: `src/remote/frame/decode-shared.ts:3` `// The result type and value-shape predicates every frame decoder is built from, in one place`.
3. The guard the copies delegate to is `isKeepAliveSetting` at `src/harness/keep-alive-setting.ts:50` `export function isKeepAliveSetting(value: unknown): value is KeepAliveSetting {`.
4. Each copy has exactly one caller: `decodeKeepAliveSetting(record.keepAlive)` in `src/remote/frame/decode-child.ts:61`, `src/remote/frame/decode-lifecycle.ts:105`, and `src/remote/frame/decode-sessions.ts:43`, each followed by a `keepAlive === false` refusal check and a conditional spread of the decoded setting.
5. In the lifecycle and sessions modules the keep-alive import is used only by the copy: `src/remote/frame/decode-lifecycle.ts:7` `import { isKeepAliveSetting, type KeepAliveSetting } from '../../harness/keep-alive-setting.js';` and `src/remote/frame/decode-sessions.ts:6` with the same text; in the child module the type also names the frame field at `src/remote/frame/decode-child.ts:24` `keepAlive?: KeepAliveSetting;`.

## Existing functionality

1. `isKeepAliveSetting` in `src/harness/keep-alive-setting.ts:50` is the shared guard every copy already delegates to, so the moved decoder keeps one source for what counts as a valid setting.
2. The predicates in `src/remote/frame/decode-shared.ts:8` (`malformed`, `nonEmptyString`, `optionalNonEmptyString`, `positiveInteger`, `nonNegativeInteger`) are the helpers each family module already imports from that one place, so the decoder joins its existing importers without a new module or barrel.
3. The three decoder call sites in `decode-child.ts`, `decode-lifecycle.ts`, and `decode-sessions.ts` already treat the result identically — absence omitted, `false` refusing the frame — so they reuse the shared function with no call-site change beyond the import.

## Implementation steps

1. In `src/remote/frame/decode-shared.ts`, add the moved `decodeKeepAliveSetting` verbatim, exported, importing `isKeepAliveSetting` and `KeepAliveSetting` from `../../harness/keep-alive-setting.js`. Delete the three family copies, add the shared import to each family module, and drop now-unused keep-alive imports (the child module keeps its `KeepAliveSetting` type import for the frame field). Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.
2. Confirm exactly one definition remains by searching for `decodeKeepAliveSetting` across `src/remote/frame/`, and that no spec or help page changes. Run `$janissary/scripts/run.mjs check-diff` via `npm --silent run check:diff -- --quiet`.

## Tests

- No new tests: this refactor changes no behavior, and `src/remote/protocol.test.ts` already pins each preserved behavior per family — a child-created frame with a limit round-tripping to a fresh object (requirements 2 and 3); a spawn frame with a limit and a fresh object, a bare spawn setting with no `limitMinutes` key, and a spawn frame with no setting and no `keepAlive` key (requirements 2 and 3); a session-state process with a limit round-tripping to a fresh object (requirements 2 and 3); and malformed settings refusing the whole frame for child-created, spawn (short limit and non-object), and session-state (requirements 2 and 3). Each family has its own case, so a copy left behind or a family wired to a divergent decoder fails that family's case.
- `src/remote/protocol.test.ts` as a whole keeps passing under the diff check, which is the regression guard for the preserved behaviors above.

## Out of scope

- Any change to what counts as a valid keep-alive setting in `src/harness/keep-alive-setting.ts` or to the frame shapes.
- New test coverage for shapes no existing case pins (for example a bare setting on a session-state process); those are separate backlog entries on this pull request and stay untouched.
- Spec or help text changes; no command, flag, binding, or user-visible behavior changes.
- Backlog entries other than the resolved copied-decoder entry, which is removed when this plan completes.

## Verification

1. Run `npm --silent run check:diff -- --quiet` after each implementation step. It must pass, including `src/remote/protocol.test.ts`.
2. Search the frame modules for `decodeKeepAliveSetting`: one exported definition in `decode-shared.ts` and one call site in each of the three family modules. A second definition is a failure.
3. Reading check: confirm the final diff touches only `src/remote/frame/decode-shared.ts`, `src/remote/frame/decode-child.ts`, `src/remote/frame/decode-lifecycle.ts`, `src/remote/frame/decode-sessions.ts`, this plan's move to `complete/`, and the removal of the resolved backlog entry. Any other file is a failure.
