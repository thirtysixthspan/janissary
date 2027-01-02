# Fix seven minor media-tab review findings on PR 2898
**Complexity: 6/10** — ~90 added production lines, 5 files, 8 requirements, 16 test scenarios (p=5.96)

## Goal

Resolve the one recorded grouped entry in `product/backlog/pull-request.md` on PR 2898, “Seven minor findings: several description line citations now point at unrelated lines, the description's looping-link refusal does not hold on the remote route, the description never mentions navigator cache reuse for unchanged remote media, remote-media relay tests still expect the uncanonicalized cache path, the recursive missing-leaf canonicalization walk exists in divergent copies, a refused authorization is re-derived by a second diagnostic walk, and the looping diagnostic's secret-path decline has no test case.” The first three findings are description corrections applied after the push in Step 8 of `work-pull-request-issue.md`; the remaining four are code and test repairs on the same branch, leaving the PR open at its new head.

## Requirements

1. Every `file:line` citation in the PR description points, at the final pushed head, at the line that supports the claim citing it; no citation lands on a blank line, an unrelated helper, or a different test.
2. The description qualifies the looping-link refusal by route: locally a self-referencing media link is refused as not a media file (or with the no-player text), while on the remote route the far-side target check refuses it as outside the workspace before any chunk crosses.
3. The remote looping-link behavior is pinned by a far-side `read-file-chunk` test and stated in `product/specs/mcp-server.md`, so the corrected description claim has a test behind it.
4. The description mentions navigator cache reuse for unchanged remote media: a navigator media open whose row size and rounded modification time match the cached copy reuses that copy without a transfer or write, recording it for write-back, and a transferred copy is published at the rounded remote modification time.
5. The four remote-media payload assertions in `src/remote/mcp-relay.test.ts` expect the canonical (`realpathSync`) spelling of the cache path, matching the media opener's canonical reporting, so the relay suite passes where the temporary directory traverses a symlink.
6. The recursive missing-leaf canonicalization walk is defined once in `src/file/read/canonical.ts` and used by the MCP file target, the file-read policy, and the remote chunk operation, with the error policy explicit at the shared walk: a missing-only policy that answers undefined on a non-missing failure, and an any-error policy that answers the location itself at the filesystem root; tests in `src/file/read/canonical.test.ts` pin both policies through the one walk.
7. `authorizeFileTarget` reports why it refused as a failure kind, carrying the lexical in-root path only for the unresolvable-canonicalization kind, and the executor converts a refusal to the media refusal only for that kind; the second diagnostic walk (`unresolvableFileTarget`) is deleted, and `resolveFileTarget` keeps its public `{ ok: false, reason }` shape.
8. A self-referencing secret media spelling (a loop named `.env.png`, whose last segment starts `.env.`) and a self-referencing protected media spelling (`.git/loop.png`) keep their preserved authorization refusal through both `authorizeFileTarget` and the executor, opening nothing; deleting the secret decline in the authorization's unresolvable branch fails these cases.

## Design decisions

- Put one private recursive walk in `src/file/read/canonical.ts` parameterized by whether a canonicalization error recurses; export it as `canonicalPathOrSelf` for the any-error policy and `tryCanonicalPathMissingLeaf` for the missing-only policy.
- Make `canonicalPathOrSelf` walk-based: an existing path answers its canonical spelling, a missing or unresolvable path answers its nearest canonical ancestor joined with the remaining segments, and the filesystem root answers itself, preserving its current answers for the absolute paths its callers pass.
- Delete the private `resolveExisting` walk in `src/file/read/policy.ts` and the private `canonicalTarget` walk in `src/remote/filesystem/read-file-chunk-operation.ts`; both call sites use `canonicalPathOrSelf`.
- Restructure `authorizeFileTarget` to resolve the lexical target and its strict canonical form once, then apply, in the existing precedence, the real-target check on that canonical form, the protected check on the requested spelling, and the protected check on the canonical relative spelling, returning the existing reason strings unchanged.
- Report authorization failure as a discriminated union: kinds `outside`, `secret`, and `protected` carry only the reason, and kind `unresolvable` additionally carries the lexical path; the kind is decided where the refusal is produced, not re-derived by the caller.
- Decide the unresolvable kind inside `authorizeFileTarget`'s strict-canonicalization failure branch: when the requested spelling is secret or protected, or the lexical target escapes the resolved root, the refusal stays `{ reason: 'Outside the workspace', kind: 'outside' }`; otherwise it is `{ reason: 'Outside the workspace', kind: 'unresolvable', path: <lexical> }`.
- In `createFileExecutor`, replace the `unresolvableFileTarget` consultation with the authorization's own kind: on an `open` refusal of kind `unresolvable`, answer `unresolvableMediaRefusal(authorized.path)` when it has one, and otherwise preserve `authorized.reason`.
- Strip the failure kind at the `resolveFileTarget` boundary so its result shape is unchanged for existing callers and tests.
- Change only the four payload expectations in `src/remote/mcp-relay.test.ts` to `realpathSync` of the cache path, the pattern already used in `src/mcp/file/tools.test.ts` and `src/mcp/file/media.test.ts`; leave the cache-path reads and stat assertions on the uncanonicalized spelling, which still name the same file.
- Leave the remote looping answer itself unchanged in code; pin it with a far-side chunk test over a self-referencing link and one clarifying sentence in the spec's file-target-resolution section, then correct the description after the push.
- Apply the three description corrections only in Step 8, after the push: recompute each line citation against the final head, qualify the looping refusal by route, and add the navigator-reuse sentence, preserving every other paragraph and the title exactly.

## Preserved behavior

1. A local `open` on a self-referencing image link is refused as `open: loop.png: not a media file.` and opens nothing, and a self-referencing `.mkv` link gets the no-player refusal; pinned by `refuses a self-referencing image link as not a media file and opens nothing` and `refuses a self-referencing mkv link with the no-player refusal and opens nothing` in `src/mcp/file/tools.test.ts`.
2. A self-referencing non-media link, an `edit` on a self-referencing image link, a media link resolving outside the root, and a media link resolving to a protected path keep their outside/protected refusals; pinned by `keeps the outside refusal for a self-referencing non-media link`, `keeps the outside refusal for edit on a self-referencing image link`, `keeps the outside refusal for a media link that resolves outside the root`, and `keeps the protected refusal for a media link that resolves to a protected path` in `src/mcp/file/tools.test.ts`.
3. A missing in-root target is still authorized as a new file without being created or read, and a missing local media file still answers with the `no such file` refusal through the opener; pinned by `authorizes a missing target under an existing root without creating or reading it` in `src/mcp/file/target.test.ts` and `leaves a missing playable file to the no such file refusal and opens nothing` in `src/mcp/file/media.test.ts`.
4. `resolveFileTarget` keeps its exact shapes for non-text, directory, secret, and protected targets; pinned by the `resolveFileTarget unchanged after the authorization split` cases in `src/mcp/file/target.test.ts`.
5. Remote chunk reads still refuse secret and protected targets (by their own path and through a link) with no bytes read, and still answer a missing nested path and a path under a regular file with the `no such file` refusal for the path as sent; pinned by `refuses a secret file by its own path and through a link, reading no bytes`, `refuses a protected file by its own path and through a link, reading no bytes`, `answers a missing nested path with the path as sent`, and `answers a target under a regular file with the no such file refusal for the path as sent` in `src/remote/filesystem/read-file-chunk-operation.test.ts`.
6. `canonicalPathOrSelf` still resolves a link to its target and keeps a missing path and a self-referencing loop at their own spelling under an already-canonical root; pinned by `canonicalPathOrSelf resolves a link to its target and keeps an unresolvable path as given` in `src/file/read/canonical.test.ts`.
7. The file navigator still reuses an unchanged remote media cached copy on a row size and rounded-time match and transfers changed media as usual; pinned by the unchanged and changed navigator cases in `src/file/navigator/manager/files.test.ts` and stated in `product/specs/file-navigator-tab.md`.

## Assumptions

1. `src/mcp/file/target.ts:91` — `const refusal = createRequestedTargetCheck(root)(relative) ?? checkProtectedPath(relative);` settles refusal precedence: the requested-target check answers before the requested-spelling protected check.
2. `src/file/read/policy.ts:103` — `return isAbsentPathError(error) ? check(resolveExisting(target)) : 'Outside the workspace';` settles that a looping target's requested check answers `Outside the workspace` before any secret or protected check on a canonical spelling runs.
3. `src/mcp/file/target.ts:65` — `function missingPath(error: unknown): boolean {` with the `ENOENT`/`ENOTDIR` comparison on the next line settles the missing-only error policy of the strict walk.
4. `src/remote/filesystem/read-file-chunk-operation.ts:16` — `} catch {` settles that the far-side walk recurses on any error, including at the filesystem root.
5. `src/file/read/policy.ts:32` — `function resolveExisting(location: string): string {` settles that the policy's private walk is the same any-error recursion over `realpathSync`.
6. `src/mcp/file/executor.ts:139` — `if (toolName === OPEN_TOOL) {` settles that the diagnostic conversion is consulted only for a local `open` refusal, inside the authorization-failure branch at lines 138–145.
7. `src/file/read/canonical.ts:5` — `export const canonicalPath = realpathSync.native;` settles the one canonical spelling (native realpath) every walk starts from.
8. `src/open/file-manager.ts:32` — `return isMediaPluginId(openerName) ? canonicalPathOrSelf(file) : file;` and `src/play/run.ts:40` — `const target = isMediaPluginId(plugin) ? canonicalPathOrSelf(file) : file;` settle that `canonicalPathOrSelf` callers pass resolved absolute files that exist at dispatch time.
9. `src/file/read/policy.ts:28` — `if (last === '.env' || last.startsWith('.env.')) return true;` settles that a `.env.png` spelling is a secret path.
10. `src/remote/mcp-relay.test.ts:852` — `expect(tab!.plugin?.payload).toMatchObject({ name, path: cached });` settles the uncanonicalized payload expectation this fix corrects, one of four.

## Existing functionality

1. `canonicalPath` in `src/file/read/canonical.ts:5` — the native realpath every walk tries first; the shared walk recurses from it.
2. `checkRealTarget` in `src/file/read/policy.ts:74` and `createRealTargetCheck` at `src/file/read/policy.ts:80` — the containment and secret predicate applied to a canonical target, reused unchanged by the restructured authorization.
3. `checkProtectedPath` in `src/file/read/policy.ts:110` — the protected-segment predicate, applied to the requested spelling and to the canonical relative spelling exactly as today.
4. `isSecretPath` in `src/file/read/policy.ts:25` — the secret-spelling predicate whose requested-spelling decline moves into the authorization's unresolvable branch.
5. `unresolvableMediaRefusal` in `src/mcp/file/media.ts:16` — the media-only conversion of a lexical path to the not-a-media or no-player refusal, kept as the executor's only conversion step.
6. `cachedRemoteCopyMatches` in `src/file/navigator/remote/file-cache.ts:51`, `rememberRemoteFile` at `src/file/navigator/remote/file-cache.ts:62`, and their use in `openNavigatorFile` at `src/file/navigator/manager/files.ts:49` — the already-implemented navigator reuse the description sentence reports; no navigator code changes.
7. `realpathSync(file)` expectations in `src/mcp/file/tools.test.ts:455` — the established pattern for payload paths reported through a canonicalizing opener, copied into the relay suite.
8. `remoteCacheFilePath` in `src/file/navigator/remote/file-cache.ts:37` — the cache spelling under the project directory whose canonical form the payload now reports; its test-side reads stay as they are.

## Implementation steps

First land the shared walk: rewrite `canonicalPathOrSelf` in `src/file/read/canonical.ts` over one private recursive helper parameterized by its error policy, export the missing-only variant as `tryCanonicalPathMissingLeaf`, delete `resolveExisting` from `src/file/read/policy.ts` in favor of `canonicalPathOrSelf`, and delete the private walk in `src/remote/filesystem/read-file-chunk-operation.ts` in favor of the same import, keeping `canonicalProtectedFailure`'s clone-prefix logic untouched; then add the walk cases to `src/file/read/canonical.test.ts` and run `$janissary/scripts/run.mjs check-diff` to confirm the policy and far-side suites still pass before touching authorization.

Next restructure authorization: rewrite `authorizeFileTarget` in `src/mcp/file/target.ts` around one strict canonical resolution with the failure-kind union, delete `unresolvableFileTarget` and the private `canonicalTarget`, strip the kind in `resolveFileTarget`, and switch `createFileExecutor` in `src/mcp/file/executor.ts` to convert only on kind `unresolvable`; rewrite the `unresolvableFileTarget` describe block in `src/mcp/file/target.test.ts` as `authorizeFileTarget` kind cases including the new `.env.png` loop decline, add executor cases for the `.env.png` and `.git/loop.png` loops to `src/mcp/file/tools.test.ts`, and run `$janissary/scripts/run.mjs check-diff` so a wrong decline or a dropped reason fails immediately.

Then correct the relay expectations: import `realpathSync` in `src/remote/mcp-relay.test.ts` and change the four payload assertions to the canonical cache path, leaving the file reads on the uncanonicalized spelling, and run `$janissary/scripts/run.mjs check-diff` to confirm the relay media cases pass.

Then pin the remote looping behavior: add the self-referencing-link case to `src/remote/filesystem/read-file-chunk-operation.test.ts` expecting the outside-workspace refusal for the path as sent, and add the one-sentence remote contrast to the file-target-resolution section of `product/specs/mcp-server.md` after the local sentence; run `$janissary/scripts/run.mjs check-diff` for the new test and confirm no spec statement contradicts it.

Finally promote the plan, remove the resolved backlog entry, publish one commit to the same branch, and only after the push apply the description corrections (verified line citations at the new head, the route-qualified looping refusal, and the navigator-reuse sentence) through `gh pr edit --body-file`, running `$janissary/scripts/run.mjs check-diff` once more on the pushed tree shape via the pre-commit check in Step 8.

## Tests

- `src/file/read/canonical.test.ts`: missing leaf under a symlinked directory answers the canonical directory plus the leaf under both policies; a self-referencing loop answers the canonical parent plus the leaf under the any-error policy and undefined under the missing-only policy; a deep missing path answers its nearest existing canonical ancestor plus the remaining segments; the existing link/missing/loop case keeps passing.
- `src/mcp/file/target.test.ts`: the rewritten authorization-kind cases — ordinary loop is `unresolvable` with its lexical path, outside link and escaping path and removed root are `outside`, missing media is authorized, protected-spelling loop declines as `outside`, and the new `.env.png` loop declines as `outside` with the preserved reason.
- `src/mcp/file/tools.test.ts`: new executor cases — a `.env.png` loop answers `Outside the workspace` and opens nothing, and a `.git/loop.png` loop answers `Outside the workspace` and opens nothing; all existing loop, edit, outside-link, and protected-link cases keep passing unchanged.
- `src/remote/mcp-relay.test.ts`: the four payload assertions (image/video open, audio queue, changed-image recopy, changed-audio recopy) expect `realpathSync` of the cache path and pass under a symlinked temporary directory.
- `src/remote/filesystem/read-file-chunk-operation.test.ts`: a self-referencing media link is refused as `Outside the workspace: loop.png.` with no bytes read, pinning the remote route the description now states.
- Preserved-behavior suites listed above run unchanged through the diff check: `src/mcp/file/media.test.ts`, `src/file/navigator/manager/files.test.ts`, and the authorization and chunk cases named in Preserved behavior.

## Out of scope

- Changing the remote looping answer in code: the far-side outside-workspace refusal is preserved and only pinned, described, and spec-stated correctly.
- Any navigator, media-routing, opener, or protocol behavior change; the navigator reuse finding is a description omission, not a behavior gap.
- Changing `createRequestedTargetCheck`'s contract for its other callers in the navigator, stat, list, exists, rename, and text-to-speech paths.
- Editing user or developer documentation under `documentation/`, or any `help/` page; no command, flag, or key binding changes.
- Changing the PR title, or any description paragraph beyond its line citations, the looping-refusal qualification, and the added navigator-reuse sentence.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (as `npm --silent run check:diff -- --quiet` in this checkout) after each implementation step until clean, then manually confirm three things: first, execute a local `open` on a `.env.png` self-link fixture through the existing executor test case and observe the preserved `Outside the workspace` refusal with no tab opened, which fails as the media refusal if the secret decline is removed; second, run the relay media cases with a symlinked temporary directory in scope and observe the payload paths equal to `realpathSync` of the cache files; third, after Step 8's description edit, read the fetched PR body at the pushed head and check every remaining `file:line` citation against that head's lines, confirming the looping refusal is route-qualified and the navigator-reuse sentence is present, with the title and all other paragraphs unchanged.
