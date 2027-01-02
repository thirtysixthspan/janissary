# Correct the cancellation step in the pull request description

**Complexity: 1/10** — 0 production lines or files, 3 requirements, 3 scenarios (p=3.07)

## Goal

Correct step 11 of pull request 2898's description so a reviewer can actually perform it. The step as written tells the reviewer to cancel an `open` call on a local image whose tab is not yet open, while it is still opening, and expects `File call cancelled.`, no image tab, and focus staying on the harness. At harness-realistic latencies a local image finishes opening before a cancel can land — the recorded trials found no tab only at a 0–1 ms abort, a tab at 3 ms and above, and even a first activation plus opening completing within 50 ms — so the tab that already opened stays in place and the step's unqualified expectation fails. The app's behavior is already settled correctly; only the description step is wrong, and this fix rewrites that step to cancel a remote media copy instead, whose copying window lasts seconds.

## Requirements

1. The description's cancellation step no longer instructs cancelling a local image open while it is still opening with an unqualified no-tab expectation. Source: the recorded backlog entry, "The description's cancellation step cannot be performed as written for a local image, because the opening completes before a harness-speed cancel can land".
2. The rewritten step cancels a remote media copy while it is still copying, and expects `File call cancelled.`, no media tab appearing, and focus staying on the harness, because a cancellation before the tab opens stops the call and opens nothing. Source: the same entry's correction — "rewrite the description step to cancel a remote media copy (a seconds-long window) or qualify it with requirement 17's already-opened clause" — and requirement 17 of `product/plans/complete/open-media-tabs-over-mcp.md`: cancelling while a media file is still opening "answers `File call cancelled.`, creates no tab and moves no focus, and a tab that already opened before the cancellation stays in place".
3. Every other paragraph of the description stays exactly as written, the title is untouched, and the corrected step carries no change-set statistics or commit references. Source: Step 8 of the work task, which applies a named description correction only after the push and preserves the rest.

## Design decisions

- Correct the description rather than the code. The recorded evidence shows the code already answers correctly when a cancellation lands before the tab opens, and requirement 17 already settles the already-opened case, so no behavior changes.
- Rewrite the step around a remote copy rather than qualifying the local step with the already-opened clause. A remote copy of a file between 20 and 60 MB opened in verification step 5 takes seconds over 512 KiB chunks, so a harness-speed cancel reliably lands before any tab exists and the expectation stays decisive; a qualified local step would accept either outcome depending on timing.
- Apply the description correction only after the commit is pushed, per Step 8 of the work task, changing only step 11 and leaving every other paragraph exactly as written.

## Preserved behavior

1. A call cancelled while a local image is opening, inside the opener, still answers `File call cancelled.` and opens nothing. Pinned by `answers File call cancelled and opens nothing when the call is cancelled while an image is opening` in `src/mcp/file/tools.test.ts`.
2. A remote copy cancelled after a chunk still answers `File call cancelled.` and publishes nothing, leaving any earlier copy intact. Pinned by `stops after a chunk when cancelled, answers cancelled, and publishes nothing` in `src/mcp/file/remote-media.test.ts`.
3. Cancellation before the tab opens opens no tab and moves no focus, and cancellation afterwards leaves the tab in place. Pinned by `product/specs/mcp-server.md#the-open-and-edit-tools`, which already states this rule and needs no change.

## Assumptions

1. A local cancellation is checked after classification and again before dispatch, at `src/mcp/file/media.ts:34`, `if (signal?.aborted) return FILE_CANCELLED`, and again inside the opener context at `src/mcp/file/media.ts:53`, so an abort landing before dispatch creates no tab.
2. A remote copy checks the signal before each chunk request and after each reply, at `src/mcp/file/remote-media.ts:65`, `if (signal.aborted) return cancelled()`, so a cancellation during the seconds-long copy stops it before the next chunk and publishes nothing.
3. The deterministic local test aborts inside a stubbed opener, at `src/mcp/file/tools.test.ts:592`, `vi.spyOn(managers.plugins, 'runOpenerResult').mockImplementation`, and does not measure HTTP timing.
4. The spec already states the settled rule, at `product/specs/mcp-server.md:45`, "Cancellation before the tab opens stops the call — including a cancellation that arrives while a media file is still opening, before its tab exists, which opens no tab and moves no focus — and cancellation afterwards leaves the tab in place."

## Existing functionality

1. `openMediaFile` in `src/mcp/file/media.ts:29` is the local media opening path whose signal checks the recorded trials exercised.
2. `copyRemoteMedia` in `src/mcp/file/remote-media.ts:46` is the remote copy whose per-chunk signal checks give the rewritten step its seconds-long window.
3. The tests named under Preserved behavior pin both cancellation paths and must keep passing on unchanged code.

## Implementation steps

1. Make no production code, spec, or help change: the spec at `product/specs/mcp-server.md#the-open-and-edit-tools` already states requirement 17's rule, and no command, flag, or key binding changes. Promote this plan from `ready/` to `complete/` and remove the resolved entry whole from `product/backlog/pull-request.md`, restoring the master comment-and-heading skeleton because it was the sole entry. Build and check with `$janissary/scripts/run.mjs check-diff`.
2. Commit and push to the same head branch, then correct only step 11 of the pull request description: cancel an `open` call on a remote media file while its copy is still running, expecting `File call cancelled.`, no media tab appearing, and focus staying on the harness. Leave every other paragraph and the title exactly as written, with no change-set statistics or commit references in the corrected step.

## Tests

This is a documentation-only plan with no code changes, so it adds no tests. Verification is by reading the spec section and the revised description step against `src/mcp/file/media.ts`, `src/mcp/file/remote-media.ts`, and requirement 17 of `product/plans/complete/open-media-tabs-over-mcp.md`, and by running the diff check so the preserved-behavior tests named above keep passing on the unchanged code.

## Out of scope

- Changing the cancellation behavior, the signal checks in `src/mcp/file/media.ts`, or the copy checks in `src/mcp/file/remote-media.ts`. The recorded root cause is the step, not the code.
- Rewriting any other description paragraph, including the summary paragraph's cancellation sentence, which the entry does not name.
- User and developer documentation, which is owned by `update-documentation.md`, not by a feature PR or plan.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then read step 11 of the corrected description against `copyRemoteMedia` at `src/mcp/file/remote-media.ts:46` and `product/specs/mcp-server.md#the-open-and-edit-tools`: the step must cancel a remote copy still running, expect `File call cancelled.` with no tab appearing and focus staying on the harness, and must no longer present the local-image cancel with its unqualified no-tab expectation. A step that still asks for a harness-speed cancel of a local image still opening is a failure. Confirm the pull request is still open, its head matches the pushed commit, and every other paragraph of the description is unchanged.
