# Refuse a looping local media link as not a media file

**Complexity: 4/10** — ~35 added production lines, 3 files, 5 requirements, 12 scenarios (p=5.19)

## Goal

A local MCP `open` of a self-referencing media link inside the harness workspace should answer the promised `open: <name>: not a media file.` refusal and open nothing, instead of telling the harness the link is outside its workspace. Nothing opens either way today; the fix corrects the refusal reason by bringing the local route into agreement with `product/specs/mcp-server.md`'s file-target section, which already promises this answer.

## Requirements

1. A local `open` on a self-referencing link with a media extension inside the root (including a link to such a loop, and a looping link in a subdirectory) is refused with `open: <name>: not a media file.` as an error and opens nothing.
2. A local `open` on a self-referencing link with an unplayable media extension (such as `.mkv`) is refused with the existing no-in-app-player text for that extension, decided from the extension alone ahead of any stat outcome, as `openMediaFile` decides it today.
3. A local `open` on a self-referencing link whose requested name is not a media file keeps the current outside-workspace refusal, and `edit` on a self-referencing media link keeps the current authorization refusal; neither takes the media route.
4. Every genuine authorization refusal is unchanged: an escaping requested path, a link that resolves outside the root, a secret path, a protected requested or canonical path, and a target under a removed root still answer exactly as they do today, including when the requested name has a media extension.
5. Ordinary local media behavior is unchanged: a valid media file and a valid link to one still open their media tabs, a missing media file still answers with the `no such file` refusal, and a directory named like a media file still answers `not a media file.`

## Design decisions

- Leave `authorizeFileTarget` in `src/mcp/file/target.ts` and `createRequestedTargetCheck` in `src/file/read/policy.ts` unchanged, so every existing authorization refusal and the whole editor route keep their current answers; the distinction between a canonicalization failure and a genuine containment refusal is drawn only on the local `open` route after authorization has already refused.
- Add one diagnostic in `src/mcp/file/target.ts` that answers only when the requested spelling is lexically inside the root, is neither secret nor protected, the root itself canonicalizes, and the target's canonicalization fails for a non-missing reason (the existing `canonicalTarget` returning `undefined`). A target that canonicalizes at all — outside, secret, or protected — declines, as do a missing target, an escaping requested path, and a missing root.
- Define the refusal text once in `src/mcp/file/media.ts`, reusing `isMediaFile` and `unplayableMediaRefusal` there: a non-media requested name declines, an unplayable extension answers its existing text, and any other media name answers `open: <name>: not a media file.` with the requested basename. No opener is dispatched and no path is opened on this route, so nothing can open through the unresolved spelling.
- Wire the two together in `src/mcp/file/executor.ts` only for the local `open` tool and only when authorization has refused; `edit` and every other local call return the authorization reason exactly as today.

## Preserved behavior

1. A link is judged by the media file it points at and opens its media tab. Pinned by `judges a link by the media file it points at` in `src/mcp/file/tools.test.ts`.
2. A link that resolves outside the root is refused as outside the workspace and never read. Pinned by `refuses a link that resolves outside the root` in `src/mcp/file/target.test.ts`.
3. A link that resolves to a protected path inside the root is refused as protected with no body read. Pinned by `refuses a link that resolves to a protected path inside the root (%s)` in `src/mcp/file/target.test.ts`.
4. A secret path is refused as secret and never read. Pinned by `refuses a secret path` in `src/mcp/file/tools.test.ts`.
5. A target under a removed authorization root is refused as outside the workspace with no body read. Pinned by `refuses a target under a missing root as outside the workspace` in `src/mcp/file/target.test.ts`.
6. A missing playable media file is left to the `no such file` refusal and opens nothing. Pinned by `leaves a missing playable file to the no such file refusal and opens nothing` in `src/mcp/file/media.test.ts`.
7. A directory named like an image is refused as not a media file and opens nothing. Pinned by `refuses a directory named like an image as not a media file` in `src/mcp/file/media.test.ts`.
8. `edit` on a media file is still refused as not a text file and opens nothing. Pinned by `still refuses edit on a png as not a text file and opens nothing` in `src/mcp/file/tools.test.ts`.
9. An unplayable container is still refused from its extension alone with no fallback tab. Pinned by `refuses open on an mkv with the media refusal and no fallback tab` in `src/mcp/file/tools.test.ts`.

## Assumptions

1. The local route authorizes before it routes to media, at `src/mcp/file/executor.ts:134`, `const authorized = authorizeFileTarget(root, requested);`, returning the authorization reason before `isMediaFile` is consulted at line 136.
2. The requested-target check answers outside for a non-missing canonicalization failure, at `src/file/read/policy.ts:103`, `return isAbsentPathError(error) ? check(resolveExisting(target)) : 'Outside the workspace';`.
3. `authorizeFileTarget` also answers outside when its canonical target is `undefined`, at `src/mcp/file/target.ts:94`, `if (realTarget === undefined) return { ok: false, reason: OUTSIDE };`.
4. `openMediaFile` already gives any other stat failure the not-a-media-file refusal, at `src/mcp/file/media.ts:45`, `if (code !== 'ENOENT' && code !== 'ENOTDIR') return \`open: ${name}: not a media file.\`;`, after the unplayable check at line 40.
5. The spec already promises this answer for a local `open`, at `product/specs/mcp-server.md:99`, `on a target whose stat fails for another reason such as a self-referencing link, is refused with \`open: <name>: not a media file.\``.

## Existing functionality

1. `authorizeFileTarget` in `src/mcp/file/target.ts` is the authorization half of local resolution and stays the single source of every current refusal; the fix only reads its refusal.
2. `canonicalTarget` and `missingPath` in `src/mcp/file/target.ts` already draw the line between a missing target and a non-missing canonicalization failure; the diagnostic reuses that line.
3. `requestedRelative` in `src/mcp/file/target.ts` already converts an absolute in-root request and refuses an escaping one; the diagnostic reuses that conversion.
4. `isMediaFile` and `unplayableMediaRefusal` in `src/mcp/file/media.ts` already define media classification and the unplayable refusal text; the new refusal reuses both.
5. `checkProtectedPath` and `isSecretPath` in `src/file/read/policy.ts` already define the protected and secret requested-spelling rules; the diagnostic declines on either.

## Implementation steps

In `src/mcp/file/target.ts`, add an exported diagnostic (working name `unresolvableFileTarget`) that takes the root and the requested path and returns the lexically resolved in-root path only when the root canonicalizes, the requested-relative conversion succeeds, the relative spelling is neither secret nor protected, the lexically resolved path is contained in the root, and `canonicalTarget` cannot canonicalize it; every other outcome returns `undefined`. Build and check with `$janissary/scripts/run.mjs check-diff`.

In `src/mcp/file/media.ts`, add an exported refusal (working name `unresolvableMediaRefusal`) that takes a path and returns `undefined` for a non-media name, the existing `unplayableMediaRefusal` text for an unplayable media name, and otherwise `open: <basename>: not a media file.`. It dispatches nothing and stats nothing; the caller has already established that the target cannot be canonicalized. Build and check with `$janissary/scripts/run.mjs check-diff`.

In `src/mcp/file/executor.ts`, in the local route only, when `authorizeFileTarget` has refused and the tool is `open`, consult the diagnostic and the media refusal and return that refusal as an error when both answer; otherwise return the authorization reason exactly as today. `edit` never consults either. Build and check with `$janissary/scripts/run.mjs check-diff`.

No spec text changes: `product/specs/mcp-server.md`'s file-target section already states the promised refusal, and this fix brings the code into agreement with it. No help page changes: no command, flag, or key binding changes.

## Tests

- `src/mcp/file/tools.test.ts` (executor level, the regression the entry names): a self-referencing `loop.png` in the workspace root answers `{ text: 'open: loop.png: not a media file.', isError: true }` through `createFileExecutor`, with no plugin tab, no editor tab, and focus unmoved; on today's code this answers `Outside the workspace`, so the case fails before the fix. The same file adds a self-referencing `loop.mkv` answering the exact no-in-app-player text (requirement 2, rejecting a helper that answers not-a-media-file first), a self-referencing `loop.txt` still answering `Outside the workspace` (requirement 3), `edit` on `loop.png` still answering `Outside the workspace` with nothing opened (requirement 3), a media-named link resolving outside the root still answering `Outside the workspace` with nothing opened, and a media-named link resolving to a protected path inside the root still answering `Protected file` with nothing opened (requirement 4; the last two reject a diagnostic that answers for every authorization failure).
- `src/mcp/file/target.test.ts`: the diagnostic returns the lexically resolved path for a self-referencing `loop.png`, and returns `undefined` for a link that resolves outside the root, a missing `.png` target, a protected requested path (`path.join('.git', 'loop.png')` as a self-link), an escaping requested path, and a target under a removed root (requirements 1 and 4).
- Preserved behavior entries 1–9 above keep passing unchanged through the same files.

## Out of scope

- Changing `createRequestedTargetCheck`, `authorizeFileTarget`, or any refusal the editor, `edit`, or remote routes answer today.
- Any answer change for a looping link whose requested name is not a media file.
- The remote media route; its far-side chunk reader already answers the not-a-media-file text for a non-regular target.
- A looping authorization root itself, whose current handling is pre-existing and not part of this entry.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Concrete check: in a scratch workspace, create `loop.png` as a symlink to itself and call the local MCP `open` tool on it through a harness in that workspace. Expected: an error answer `open: loop.png: not a media file.` and no tab opens. The failure this guards against is an answer of `Outside the workspace` for a link inside the workspace. The executor-level case in `src/mcp/file/tools.test.ts` pins exactly this interaction without a scratch instance.
