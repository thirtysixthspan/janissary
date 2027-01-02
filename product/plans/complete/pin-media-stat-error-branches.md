# Pin the media opener's stat-error branches with tests
**Complexity: 1/10** — 0 added production lines, 0 production files, 2 requirements (p=2.76)

### Goal

Pin the two stat-error outcomes behind the missing-file fallthrough in `openMediaFile` with tests, so a change to its error-code check that miswords the refusal for an unreachable or looping media path fails the suite instead of passing it green. This is the recorded entry in `product/backlog/pull-request.md` on pull request 2898, quoted in Requirements.

### Requirements

1. A playable target under a regular file, whose stat fails with `ENOTDIR`, falls through to the no-such-file refusal and opens nothing, from the recorded entry: "an `ENOTDIR` target under a regular file, which should also fall through to the no-such-file refusal" and "a version listing only `ENOENT` and misrefusing the `ENOTDIR` target as not a media file" passes every in-scope case today.
2. A playable target whose stat fails with any other error, such as `ELOOP` from a self-referencing `loop.png` link, is refused with `open: loop.png: not a media file.` and opens nothing, from the recorded entry: "another stat error such as `ELOOP` from a self-referencing `loop.png` link, which should return `open: loop.png: not a media file.`" and "a version deleting the error-code check so every stat error falls through passes all in-scope cases".

### Design decisions

- Add both cases to the existing refusals suite in `src/mcp/file/media.test.ts`, beside the directory case and the missing-file case whose branches they complete, so all four stat outcomes sit together: not a regular file, `ENOENT`, `ENOTDIR`, and any other error.
- Build each target on the real filesystem under a fresh root — a regular file as the parent for `ENOTDIR`, and a link that points at itself for `ELOOP` — because the branches are the host's stat error codes, and a stubbed stat would only echo the code the test chose.
- Assert the exact refusal text plus that no plugin opener ran and no plugin or editor tab opened, because each wrong version named in the entry is caught only by the text: the fallthrough-everything version still opens nothing for a looping link, and the `ENOENT`-only version still calls no opener for an `ENOTDIR` target.
- Change no production code, because the behavior is already correct; the recorded defect is the missing cases, and the entry's own reading of the code settles both outcomes.

### Preserved behavior

1. A directory named like an image is still refused as not a media file and opens no image tab; the regression that must never occur is the new stat-error cases being bought by weakening the not-a-regular-file refusal. Representative existing test: 'refuses a directory named like an image as not a media file' in `src/mcp/file/media.test.ts`.
2. A missing playable file still falls through to the no-such-file refusal and opens nothing; the regression that must never occur is the `ENOTDIR` case being confused with, or replacing, the `ENOENT` fallthrough. Representative existing test: 'leaves a missing playable file to the no such file refusal and opens nothing' in `src/mcp/file/media.test.ts`.
3. A resolved media file still opens in its plugin tab; the regression that must never occur is a stat outcome for an ordinary file being diverted into either new refusal. Representative existing test: 'opens a resolved image in the image tab in the harness group with focus' in `src/mcp/file/media.test.ts`.

### Assumptions

1. `src/mcp/file/media.ts:39` — `if (code !== 'ENOENT' && code !== 'ENOTDIR') return \`open: ${name}: not a media file.\`;` is the error-code check whose `ENOTDIR` arm and other-error arm the new cases pin, inside the catch at `src/mcp/file/media.ts:37` — `} catch (error) {`.
2. `src/open/file-manager.ts:92` — `context.note(\`open: ${file}: no such file\`);` is the missing-file refusal `openResolved` notes when the target does not exist, which is where an `ENOTDIR` fallthrough lands because `existsSync` answers false for a path under a regular file.
3. `src/mcp/file/media.test.ts:286` — `it('leaves a missing playable file to the no such file refusal and opens nothing', async () => {` pins the `ENOENT` arm today, and the directory case at `src/mcp/file/media.test.ts:274` — `it('refuses a directory named like an image as not a media file', async () => {` pins the successful-stat non-file arm, leaving exactly the two recorded arms unpinned.

### Existing functionality

1. The refusals suite at `src/mcp/file/media.test.ts:234` — `describe('openMediaFile refusals', () => {`, whose directory and missing cases already assert the exact refusal text beside `pluginTab(managers, 'image')` being undefined and no editor tab existing; the new cases extend it in the same shape.
2. The `tempRoot`, `mediaFixture` and `mediaFile` helpers at `src/mcp/file/media.test.ts:18` — `function tempRoot(): string {`, reused unchanged so each case builds fresh state and cleans up through the suite's existing teardown, and `symlinkSync` is already imported at `src/mcp/file/media.test.ts:2` for the self-referencing link.
3. The `runOpenerResult` spy pattern at `src/mcp/file/media.test.ts:266` — `const runOpenerResult = vi.spyOn(managers.plugins, 'runOpenerResult');`, reused to assert no plugin opener is called for either stat-error target.

### Implementation steps

1. In `src/mcp/file/media.test.ts`, in the refusals suite after the missing-file case, add an `ENOTDIR` case: write a regular file under a fresh root to act as the parent, pass a playable path beneath it to `openMediaFile`, and expect exactly `open: <file>: no such file`, the opener spy never called, no image tab, and no editor tab. Build and check with `$janissary/scripts/run.mjs check-diff`, and with `npm --silent run check:diff -- --quiet` per the work task, fixing any failure before the next step.
2. Add an other-error case beside it: create `loop.png` as a link pointing at itself under a fresh root, pass it to `openMediaFile`, and expect exactly `open: loop.png: not a media file.`, the opener spy never called, no image tab, and no editor tab. Change no production file. Run the same checks again.

### Tests

- `src/mcp/file/media.test.ts`: the `ENOTDIR` case (requirement 1) rejects a wrong version listing only `ENOENT`, which would answer `not a media file` instead of the no-such-file text; the self-referencing link case (requirement 2) rejects a version deleting the error-code check, which would fall through and answer no-such-file instead of `not a media file`. Both expected texts come from the recorded entry, not from re-deriving the code's condition.
- Preserved behavior is pinned by the existing tests named under Preserved behavior, which keep passing unchanged.

### Out of scope

- Any change to `src/mcp/file/media.ts` or any other production code; the behavior under test is already correct.
- Wiring the MCP executor through the media module and remote media opening; those are later subplans on this pull request, and no reachable behavior changes here.
- Specification and help edits: the media module is not yet wired into the MCP `open` tool, so `product/specs/mcp-server.md` describes only the editor route today, and the stat-refusal wording belongs to the spec update that wiring carries; nothing reachable is left false by this fix.

### Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`, then confirm the new cases pass against the unchanged code. Then, as the concrete manual check, make each wrong version in turn — first delete the error-code condition so every stat error falls through, rerun the media tests through the diff check, and confirm the `loop.png` case fails by answering no-such-file instead of `not a media file`; then restore it and narrow the fallthrough to only `ENOENT`, rerun, and confirm the `ENOTDIR` case fails by answering `not a media file` instead of no-such-file. Restore the file exactly after each and rerun the diff check to green. The visible failures are the two misworded refusals the recorded entry names, where the suite previously stayed green.
