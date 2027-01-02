# Fix five minor review findings on open-media-tabs-over-mcp

**Complexity: 5/10** — ~25 added production lines, 6 files, 6 requirements (p=5.37)

## Goal

Resolve the one recorded grouped entry on pull request 2898: five minor findings from the full review of opening image, video and audio tabs over MCP — an unproven before-transcript in the PR description, a remote copy that can accept an invalid first chunk from a matching cache, a local file call that authorizes its target twice, harness and plugin-host test wiring rebuilt in three suites, and the file-stamp close-time drop left to each plugin adopter instead of the shared helper. Each finding is fixed at its own layer and the PR stays open on the same branch, with the description corrected only where the entry names it.

## Requirements

1. The PR description's Behavior examples no longer present a before-transcript refusal without a proving citation, and every other paragraph of the description is preserved exactly. Source: the entry's first finding.
2. A remote media copy whose first chunk is empty for a non-empty file, or longer than its reported size, is refused as changed while copying after that one request and leaves any earlier copy intact, even when a cached copy matches the reported size and modification time. Source: the entry's second finding and requirement 16 of `product/plans/complete/open-media-tabs-over-mcp.md`.
3. A local `open` or `edit` call authorizes its target once: media routing and editor classification both describe the one authorized canonical path, with no second canonicalization walk of the root and target for the same call. Source: the entry's third finding.
4. The harness-tab and plugin-host wiring shared by `src/mcp/file/media.test.ts`, `src/mcp/file/tools.test.ts` and `src/remote/mcp-relay.test.ts` is built by one shared test fixture, so a wiring change is made once; each suite keeps only its own disposal bookkeeping and suite-specific setup. Source: the entry's fourth finding.
5. Dropping a file stamp when its tab closes is owned by the shared helper in `src/plugins/files.ts`: the helper provides the drop, its documentation states the adopter's obligation to wire it, and the image and video plugins use it from `tabClosed` instead of each deleting from the stamp map themselves. Source: the entry's fifth finding.
6. The audio plugin keeps its existing stamp lifetime — cleared by the created-tab reset and deleted on remove-track — because it does not adopt `openOrRefreshFileTab` and its single tab's stamps are scoped to the playlist it rebuilds on creation. Source: the entry's fifth finding, which names the audio pattern as a contrast, not a defect in its outcome.

## Design decisions

- Remove the before-transcript lines from the Behavior examples rather than citing the base commit: the former refusal is true historically but no code path or test at the head proves the former `open` route, and a pinned historical citation would go stale. The correction is applied after the push, per Step 8 of the work task, and touches only that code block.
- In `copyRemoteMedia` (`src/mcp/file/remote-media.ts`), check `firstChunkInvalid` before the matching-cache return, beside the existing size-limit check that already wins over a matching cache. One reordered pair of lines; the changed-while-copying refusal text and the one-request limit are unchanged.
- Split `resolveFileTarget` in `src/mcp/file/target.ts` into its existing `authorizeFileTarget` call plus a new `resolveAuthorizedFileTarget(path)` that applies only the missing-file and text classification to an already-authorized canonical path. The executor passes its one authorization result to it, and `resolveFileTarget` delegates to it so its external behavior is unchanged for its other callers and tests.
- Put the shared wiring in one new test-support module, `src/mcp/file/file-test-fixture.ts`, following the `src/tab/root-tab-test-fixture.ts` precedent: it builds the seeded `TabManager`, the `build` harness tab in group review, the `editorWatch` stub, the `OpenFileManager`, the `nativeCommandSettings` stub and a tracked `TabPluginHost`, and it exports the plugin-host installation alone for the relay suite, whose managers are assembled differently. Suites keep their own `hosts` arrays and `afterEach` disposal.
- Add `dropFileStamp(stamps, instanceKey)` beside `recordFileStamp` in `src/plugins/files.ts`, mirroring its signature, and state in the `openOrRefreshFileTab` documentation that an adopter must wire its `tabClosed` through the drop or a closed tab's stamp lingers. The image and video activations call it; no behavior changes because both already delete the same key.
- Update only the remote-copy paragraph of `product/specs/mcp-server.md` to state that an invalid first chunk refuses the copy even when the cached copy matches, before the size-and-modification-time comparison decides reuse. The other findings change no user-visible behavior: single authorization is internal, the fixture is test-only, the stamp drop already happens on close, and the description correction is not product behavior.

## Preserved behavior

1. Opening an unchanged remote media file still sends one chunk request and copies nothing further. Pinned by `returns an unchanged seeded copy after exactly one request and writes nothing` in `src/mcp/file/remote-media.test.ts`, which keeps passing because a valid first chunk still reaches the cache check.
2. A local text `open` still opens the editor in the calling harness's group, and `edit` on a `.png` is still refused as not a text file with nothing opened. Pinned by `opens a local editor in the calling harness group for a background harness` and `still refuses edit on a png as not a text file and opens nothing` in `src/mcp/file/tools.test.ts`.
3. `resolveFileTarget` refusals are unchanged: non-text and directory targets answer `Not a text file`, secret and protected targets keep their reasons, and a missing target under an existing root answers as a new file. Pinned by the `resolveFileTarget unchanged after the authorization split` cases in `src/mcp/file/target.test.ts`.
4. Closing an image or video tab still drops its stamp while another open tab's stamp is kept. Pinned by `drops the stamp of a closed tab and keeps the stamp of an open tab` in `src/plugins/image/activate.test.ts` and in `src/plugins/video/activate.test.ts`.
5. The relay suite's remote media opening, edit refusal and cancellation cases still exercise the same real `TabPluginHost` wiring. Pinned by the media cases in `src/remote/mcp-relay.test.ts` that call the shared host installation.

## Assumptions

1. `copyRemoteMedia` applies the size limit before the cache check today, at `src/mcp/file/remote-media.ts:55` with `if (first.size > REMOTE_MEDIA_MAX_BYTES)`, so the invalid-first-chunk check winning over a matching cache matches the established precedence.
2. `resolveFileTarget` is exactly `authorizeFileTarget` plus classification, at `src/mcp/file/target.ts:116` with `const authorized = authorizeFileTarget(root, requested)`, so factoring the second half out does not change its results.
3. The three suites' wiring is identical where it overlaps: `mediaFixture` in `src/mcp/file/media.test.ts` and `executorFixture` in `src/mcp/file/tools.test.ts` differ only in the harness tab's workspace option, and `installPluginHost` in `src/remote/mcp-relay.test.ts` repeats only the settings stub, host construction and tracking.
4. `tabClosed` receives the tab's instance key, which for image and video tabs is the file path the stamps are keyed by, at `src/plugins/image/activate.ts:79` with `stamps.delete(instanceKey)`.
5. No current code path or test proves the former local `open` refusal of a media file as `Not a text file`: the `Not a text file` case in `src/mcp/file/tools.test.ts` covers `edit` on a png, so the before-transcript cannot gain a head citation and must go.

## Existing functionality

1. `recordFileStamp` and `sameFileStamp` in `src/plugins/files.ts` already own recording and comparing stamps keyed by file path; `dropFileStamp` joins them as the one close-time counterpart.
2. `classifyTextFile` in `src/mcp/file/target.ts` already performs the text classification `resolveAuthorizedFileTarget` delegates to for an existing authorized path.
3. `seedRootTab` in `src/tab/root-tab-test-fixture.ts` already seeds the root tab every suite repeats; the shared fixture builds on it rather than restating it.
4. `cachedRemoteCopyMatches` in `src/file/navigator/remote/file-cache.ts` already decides cache reuse on size and whole-millisecond modification time; the fix only reorders it behind the first-chunk validity check.

## Implementation steps

Land in this order, each leaving the tree green with `$janissary/scripts/run.mjs check-diff` after it:

1. **Refuse an invalid first chunk from a matching cache.** In `copyRemoteMedia`, move the `firstChunkInvalid` refusal above the `cachedRemoteCopyMatches` return. Add the two matching-cache cases to `src/mcp/file/remote-media.test.ts`: an empty first chunk for a 12-byte reported size with a 12-byte copy seeded at the reported modification time, and a 13-byte first chunk for a 12-byte reported size with the same seed; each expects the changed-while-copying refusal after exactly one request with the seeded copy and its modification time intact. These fail before the reorder (the cached path is returned) and pass after.
2. **Authorize a local file target once.** Add `resolveAuthorizedFileTarget` to `src/mcp/file/target.ts`, make `resolveFileTarget` delegate to it after its authorization, and have `createFileExecutor` in `src/mcp/file/executor.ts` pass its authorized path to it instead of calling `resolveFileTarget(root, requested)` again, dropping the now-unused import. Add `resolveAuthorizedFileTarget` cases to `src/mcp/file/target.test.ts` for an existing text file, a non-text file and a missing path, matching `resolveFileTarget`'s current answers. A counting seam at the target module was tried and dropped: it does not observe the authorization call internal to `resolveFileTarget`, so the structural change plus the helper cases are the pin. Update the remote-copy paragraph of `product/specs/mcp-server.md` for step 1's rule in this step.
3. **Own the stamp drop in the shared helper.** Add `dropFileStamp` to `src/plugins/files.ts`, document the adopter's `tabClosed` obligation on `openOrRefreshFileTab`, and wire the image and video `tabClosed` handlers through it. Add a `dropFileStamp` case to `src/plugins/files.test.ts` showing the dropped key is gone, a sibling stamp is kept, and dropping an unknown key is a no-op.
4. **Build the test wiring once.** Add `src/mcp/file/file-test-fixture.ts` exporting the full MCP file fixture (seeded tab manager, harness tab with an optional workspace, editor watch stub, open-file manager, settings stub and tracked plugin host) and the plugin-host installation alone. Rewrite `mediaFixture`, `executorFixture` and the relay's `installPluginHost` to delegate to it, keeping each suite's locals and disposal. Existing suites are the verification: their assertions are untouched.
5. **Correct the description after publishing.** Push first, then remove the before-transcript lines from the Behavior examples in the PR body with `gh pr edit --body-file`, preserving every other paragraph exactly and leaving the title alone.

## Tests

- `src/mcp/file/remote-media.test.ts`: `refuses an empty first chunk from a matching cache and leaves the seeded copy intact` and `refuses a first chunk longer than the reported size from a matching cache and leaves the seeded copy intact` — requirement 2; each seeds a copy matching the reported size and modification time so the pre-fix cache return is what fails.
- `src/mcp/file/target.test.ts`: `resolveAuthorizedFileTarget` answers for an existing text file, a non-text file and a missing path without re-authorizing — requirement 3.
- `src/mcp/file/tools.test.ts`: unchanged placement and refusal assertions passing through the one-authorization executor path — requirement 3, pinned structurally by the helper cases above and verified during implementation that a module-level counting seam does not observe the internal call and was therefore not kept.
- `src/plugins/files.test.ts`: `dropFileStamp` removes only the named stamp and tolerates an unknown key — requirement 5.
- `src/plugins/image/activate.test.ts`, `src/plugins/video/activate.test.ts`, `src/plugins/audio/activate.test.ts`, `src/mcp/file/media.test.ts` and `src/remote/mcp-relay.test.ts`: unchanged assertions passing through the helper and shared fixture — requirements 4, 5 and 6, and the preserved behaviors above.

## Out of scope

- Rewriting or removing the audio plugin's created-tab stamp clear or its remove-track delete; its lifetime is playlist-scoped and already pinned.
- Citing historical code for the former refusal anywhere in the description, or revising any other description paragraph, including line citations the fix shifts.
- Changing `authorizeFileTarget`, `resolveFileTarget`'s answers, the remote protocol, or any refusal text.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`; no help page describes these internals.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after each step. Then confirm concretely: the two new matching-cache remote-media cases fail with the reorder reverted and pass with it in place; `gh pr view` shows the body without the before-transcript lines and every other paragraph unchanged after the description correction; the PR remains open on `feature/open-media-tabs-over-mcp` with its head at the pushed commit.
