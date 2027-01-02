# Pin the media opener's non-media fallthrough with a test
**Complexity: 1/10** — 0 added production lines, 0 production files, 3 requirements (p=3.07)

### Goal

Pin the fallthrough of `openMediaFile` for a non-media file with a test, so a change that lets a text file into the media opener — opening it in the wrong tab or failing the open outright — fails the suite instead of passing it green. This is the first recorded entry in `product/backlog/pull-request.md` on pull request 2898, quoted in Requirements.

### Requirements

1. An existing `readme.md` file passed to `openMediaFile` resolves to `undefined`, the fallthrough that leaves the file to the editor route, from the recorded entry: "No test calls the media opener with a non-media file to pin its fallthrough" and "No case passes an existing `readme.md` and expects `undefined` with no plugin tab and no editor tab opened."
2. That call opens no plugin tab and no editor tab, and never calls a plugin opener, from the recorded entry: "expects `undefined` with no plugin tab and no editor tab opened" and "a version dropping that check in `mediaDeclaration` alone would dispatch the markdown opener and open a markdown tab, and a version dropping the guard in `openMediaFile` would throw inside `servesContentType`, yet both pass every in-scope case."
3. The same fallthrough holds for the other extensions `isMediaFile` already answers false for, an existing `notes.txt` and an existing `archive.zip`, each resolving to `undefined` with no tab opened, because they reach the opener lookup by different routes — a text opener, a plugin opener and no opener — and a wrong version could dispatch any of them.

### Design decisions

- Add the cases to the existing classification-agreement suite in `src/mcp/file/media.test.ts`, beside the media rows that assert classification and opening agree, so the non-media side of the agreement sits with the media side it mirrors.
- Pass a file that exists on disk to `openMediaFile`, built with the suite's existing file helper, because the recorded entry names "an existing `readme.md`" and an existing file is what the fallthrough must leave to the editor route in real use.
- Assert the full fallthrough — classification false, result `undefined`, the plugin opener never called, and no plugin tab and no editor tab — because each half alone would let one of the recorded wrong versions pass: the result alone misses a tab opened as a side effect, and the tab counts alone miss a refusal text returned instead.
- Change no production code, because the behavior is already correct and already specified; the recorded defect is the missing case, and the separation the entry describes between the shared classification and the opener guard is exactly what the new case pins from the outside.

### Preserved behavior

1. A playable image, video or audio file that `isMediaFile` classifies as media still opens in its matching plugin tab through `openMediaFile`; the regression that must never occur is the new non-media case being bought by weakening the media route. Representative existing test: 'opens a resolved image in the image tab in the harness group with focus' in `src/mcp/file/media.test.ts`.
2. An external-only container classified as media is still refused with its exact `no in-app player` text and no plugin tab; the regression that must never occur is a non-media file reaching that refusal instead of the fallthrough. Representative existing test: 'refuses %s, which it classifies as media, with its exact text' in `src/mcp/file/media.test.ts`.
3. A missing playable file still falls through to the no-such-file refusal and opens nothing; the regression that must never occur is the new existing-file fallthrough being confused with the missing-file one. Representative existing test: 'leaves a missing playable file to the no such file refusal and opens nothing' in `src/mcp/file/media.test.ts`.

### Assumptions

1. `src/mcp/file/media.ts:20` — `function mediaDeclaration(file: string): TabPluginDeclaration | undefined {` is the one definition `isMediaFile` answers through, and its opener lookup plus `MEDIA_PLUGIN_IDS` membership test are the check a wrong version could drop to dispatch a non-media opener.
2. `src/mcp/file/media.ts:29` — `const declaration = mediaDeclaration(file);` is followed immediately by the guard that returns `undefined` when no media declaration is found, and dropping that guard is the second recorded wrong version, throwing inside `servesContentType` on an undefined declaration.
3. `src/mcp/file/media.test.ts:88` — `['notes.txt', false],` together with the `readme.md` and `archive.zip` rows directly below it, is the settled list of non-media extensions the classification already pins, and the new opener cases mirror that list.

### Existing functionality

1. The `mediaFixture` harness setup and the `mediaFile` helper that writes an existing file under a fresh root, at `src/mcp/file/media.test.ts:31` — `function mediaFixture(root: string) {` and `src/mcp/file/media.test.ts:51` — `function mediaFile(root: string, name: string): string {`, reused unchanged so each case builds fresh state and cleans up through the suite's existing teardown.
2. The classification-agreement suite at `src/mcp/file/media.test.ts:101` — `describe('openMediaFile classification agreement', () => {`, whose media rows already assert `isMediaFile(file)` beside the `openMediaFile` result and tab outcome, extended with the non-media rows in the same shape.
3. The `runOpenerResult` spy pattern at `src/mcp/file/media.test.ts:223` — `const runOpenerResult = vi.spyOn(managers.plugins, 'runOpenerResult');`, reused to assert no plugin opener is ever called for a non-media file, and the tab-filter assertions beside it that count plugin tabs and editor tabs.

### Implementation steps

1. In `src/mcp/file/media.test.ts`, extend the classification-agreement suite with cases for `notes.txt`, `readme.md` and `archive.zip`: for each, write the existing file under a fresh root with the existing helper, assert `isMediaFile(file)` is false, spy on `runOpenerResult`, call `openMediaFile(managers, LABEL, file)`, and expect the result to be `undefined`, `runOpenerResult` never to have been called, and no plugin tab and no editor tab to exist. Change no production file. Build and check with `$janissary/scripts/run.mjs check-diff`, and with `npm --silent run check:diff -- --quiet` per the work task, fixing any failure before the next step.

### Tests

- `src/mcp/file/media.test.ts`: one parameterized case per non-media extension — the existing `readme.md` resolves to `undefined` with no plugin tab, no editor tab and no opener call (requirements 1 and 2); the existing `notes.txt` and `archive.zip` do the same (requirement 3). Each case rejects a wrong implementation: dropping the media-plugin check in `mediaDeclaration` dispatches the markdown opener for `readme.md` and opens a markdown tab, and dropping the guard in `openMediaFile` throws inside `servesContentType`, so both wrong versions fail while the literal expected `undefined` comes from the requirement, not from the code.
- Preserved behavior is pinned by the existing tests named under Preserved behavior, which keep passing unchanged.

### Out of scope

- Any change to `src/mcp/file/media.ts` or any other production code; the behavior under test is already correct.
- The other recorded entry in `product/backlog/pull-request.md`, covering the stat-error branches behind the missing-file fallthrough, which stays in the backlog untouched.
- Wiring the MCP executor through the media module, remote media opening, and any tool-description wording; those are later subplans on this pull request.
- Specification and help edits: no reachable behavior changes, and `product/specs/open.md` already describes plain `open` of a text file reaching the editor while media openers claim only their own types, so nothing there is left false by this fix.

### Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`, then confirm the new cases pass against the unchanged code. Then, as the concrete manual check, temporarily drop the media-plugin membership test inside `mediaDeclaration` and rerun the media tests through the diff check: the `readme.md` case must fail by dispatching the markdown opener instead of returning `undefined` with no tab; restore the file exactly and rerun the diff check to green. The visible failure is a markdown tab opened for a non-media file where the suite previously stayed green.
