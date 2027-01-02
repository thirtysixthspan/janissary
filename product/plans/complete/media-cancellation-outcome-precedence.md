# Pin media-opening cancellation precedence over rejected and failed outcomes
**Complexity: 1/10** — 0 production lines and files, 3 precedence requirements, 3 scenarios (p=3.07)

## Goal

The in-flight cancellation tests for media opening never combine an aborted signal with the host's rejected or failed outcome, so the media refusal mapping's precedence can be changed without failing them. This fix adds the missing combinations so reordering that mapping turns a test red instead of silently surfacing the host's internal `cancelled` reason or reporting a disabling plugin failure as a plain cancellation.

## Requirements

1. When the call's signal aborts while a media opener is in flight and the host returns a rejected outcome whose reason is `cancelled`, `openMediaFile` answers `File call cancelled.` rather than that reason, and opens no media tab. Source: the recorded entry and requirement 17 of `product/plans/complete/open-media-tabs-over-mcp.md`, that cancelling while a media file is still opening answers `File call cancelled.`
2. When the signal aborts while a media opener is in flight and the host returns a failed outcome, `openMediaFile` answers the standard plugin failure text rather than `File call cancelled.`, so a failure that disabled the plugin is not reported as a plain cancellation. Source: the recorded entry and the settled mapping order in requirement 17's plan, a failed outcome ahead of the aborted check.
3. When the signal aborts while a media opener is in flight and the opener throws, `openMediaFile` answers the thrown error's text rather than `File call cancelled.`. Source: the recorded entry's evidence that the thrown-error case runs without an aborted signal, and the same settled mapping order with a thrown error ahead of the aborted check.

## Design decisions

- Add the combinations as cases in `src/mcp/file/media.test.ts` under `openMediaFile plugin outcomes`, aborting the controller inside the stubbed `runOpenerResult` before it returns the rejected, failed, or thrown outcome, exactly as the existing aborted-with-`ok` case aborts before returning `ok`.
- Make no production change: `mappedRefusal` already implements the settled order, so this fix pins it with tests and states it in the spec rather than changing behavior.
- State the precedence in the `open` and `edit` tools section of `product/specs/mcp-server.md`: a failed or thrown opener outcome keeps its own text when cancellation lands during opening, while a rejected `cancelled` outcome answers `File call cancelled.`.

## Preserved behavior

1. A failed outcome without cancellation keeps answering `Tab plugin "image" disabled: boom.`; moving the aborted check must never change that text. Representative test: `returns the standard plugin failure text for a failed outcome` in `src/mcp/file/media.test.ts`.
2. A rejected outcome without cancellation keeps returning its reason verbatim. Representative test: `returns a rejected outcome reason verbatim` in `src/mcp/file/media.test.ts`.
3. A successful outcome whose signal aborted in flight keeps answering `File call cancelled.` with no tab and no focus move. Representative test: `answers File call cancelled when the signal aborts while a successful opener outcome is in flight` in `src/mcp/file/media.test.ts`.
4. A successful outcome after the calling tab is gone keeps answering `File call cancelled.`; a failed outcome with the calling tab gone keeps its failure text. Representative tests: `answers File call cancelled when the calling tab is gone after a successful outcome` and `keeps the failure text when the calling tab is also gone after a failed outcome` in `src/mcp/file/media.test.ts`.

## Assumptions

1. `src/mcp/file/media.ts:94` — `if (refusal.text !== undefined) return refusal.text;` a captured refusal is mapped first, ahead of every outcome and the aborted check.
2. `src/mcp/file/media.ts:95` — `if (failure !== undefined) return errorText(failure.error);` a thrown error is mapped ahead of the aborted check.
3. `src/mcp/file/media.ts:96` — `if (outcome?.status === 'failed') return pluginFailureMessage(outcomePluginId, outcome.error);` a failed outcome is mapped ahead of the aborted check.
4. `src/mcp/file/media.ts:97` — `if (signal?.aborted) return FILE_CANCELLED;` the aborted check sits ahead of a rejected outcome's reason.
5. `src/plugins/host/index.ts:167` — `if (signal?.aborted) return { status: 'rejected', reason: 'cancelled' };` the host's internal `cancelled` reason is the rejected outcome the media mapping must never surface for an aborted call.
6. `src/mcp/file/cancelled.ts:1` — `export const FILE_CANCELLED = 'File call cancelled.';` the one cancellation answer text.

## Existing functionality

1. `src/mcp/file/media.ts:86` — `function mappedRefusal(` is the single mapping whose precedence the new cases pin; no new mapping is introduced.
2. `src/mcp/file/media.test.ts:399` — `answers File call cancelled when the signal aborts while a successful opener outcome is in flight` is the abort-inside-the-stub pattern the new cases reuse.
3. `src/mcp/file/media.test.ts:331` — `returns the standard plugin failure text for a failed outcome`, `:344` `returns a rejected outcome reason verbatim`, and `:357` `returns a throw escaping the opener as its error text` are the un-aborted outcome cases the new cases mirror with an aborted signal.
4. `src/plugins/host/index.test.ts` — `does not invoke the opener when the call is cancelled while the plugin activates` pins the host's rejected `cancelled` outcome that the media cases feed through `openMediaFile` by stubbing the same outcome.
5. `product/specs/mcp-server.md:43` — `### The \`open\` and \`edit\` tools` already promises that cancellation while a media file is still opening opens no tab and moves no focus; the precedence sentence extends that paragraph.

## Implementation steps

1. In `src/mcp/file/media.test.ts`, add three cases to `openMediaFile plugin outcomes`: abort inside the stubbed `runOpenerResult` and return a rejected `cancelled` outcome, abort and return a failed outcome, and abort and throw. Each asserts its exact answer text and that no image tab opened. Build with `$janissary/scripts/run.mjs check-diff` after the step.
2. Verify each new case rejects a wrong implementation by temporarily reordering `mappedRefusal` in `src/mcp/file/media.ts` — the aborted check below the rejected check, and the aborted check above the failed and thrown checks — and confirming the new cases fail, then restore the file unchanged. Build with `$janissary/scripts/run.mjs check-diff` after restoring.
3. In `product/specs/mcp-server.md`, state the precedence in the `open` and `edit` tools paragraph beside the existing cancellation promise. Build with `$janissary/scripts/run.mjs check-diff` after the step.

## Tests

- `src/mcp/file/media.test.ts`, `answers File call cancelled when the signal aborts while a rejected cancelled outcome is in flight`: requirement 1; a mapping that checks a rejected reason before the aborted signal would answer `cancelled` and fail.
- `src/mcp/file/media.test.ts`, `keeps the plugin failure text when the signal aborts while a failed outcome is in flight`: requirement 2; a mapping that checks the aborted signal before a failed outcome would answer `File call cancelled.` and fail.
- `src/mcp/file/media.test.ts`, `keeps the thrown error text when the signal aborts while the opener throws`: requirement 3; a mapping that checks the aborted signal before a thrown error would answer `File call cancelled.` and fail.

## Out of scope

- Changing the precedence itself, the host's `runGuarded` cancellation outcome, or any production code in `src/mcp/file/media.ts` and `src/plugins/host/index.ts`.
- Repeating the combinations at the tool layer in `src/mcp/file/tools.test.ts`; the mapping under test lives in `openMediaFile`, and the existing tool-level aborted-with-`ok` case already pins the executor route.
- The other recorded entries in `product/backlog/pull-request.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm it passes. Then confirm the fault detection concretely: with the aborted check temporarily moved below the rejected check in `mappedRefusal`, the new rejected case fails by answering `cancelled`; with the aborted check temporarily moved above the failed and thrown checks, the new failed and thrown cases fail by answering `File call cancelled.`; restoring `src/mcp/file/media.ts` unchanged makes all three pass again. A failure to turn red under either reorder, or a pass after restoring that is not green, shows the fix is incomplete.
