<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No test calls the media opener with a non-media file to pin its fallthrough.
Severity: 5/10, Risk: 4/10
This misses *Covers error and empty cases* and *Rejects a wrong implementation*. In `src/mcp/file/media.test.ts` the `isMediaFile` rows answer false for `notes.txt`, `readme.md`, and `archive.zip`, but every `openMediaFile` case uses a media extension, including the extension refusals for `.mkv` and `.wma`, whose openers are media plugins. No case passes an existing `readme.md` and expects `undefined` with no plugin tab and no editor tab opened. `mediaDeclaration` in `src/mcp/file/media.ts` repeats the media-plugin check separately from `isMediaFile` and `openMediaFile` returns `undefined` when it finds no media declaration; a version dropping that check in `mediaDeclaration` alone would dispatch the markdown opener and open a markdown tab, and a version dropping the guard in `openMediaFile` would throw inside `servesContentType`, yet both pass every in-scope case.
A caller relying on the fallthrough to leave text files to the editor route would open text files in the wrong tab or fail the open outright, with the suite staying green.


* No test covers the stat-error branches behind the missing-file fallthrough.
Severity: 4/10, Risk: 3/10
This misses *Covers error and empty cases*. In `src/mcp/file/media.test.ts`, "refuses a directory named like an image as not a media file" covers the not-a-file stat result and "leaves a missing playable file to the no such file refusal and opens nothing" covers an `ENOENT` stat error falling through to `openResolved`. No case covers the other two stat outcomes in `src/mcp/file/media.ts`: an `ENOTDIR` target under a regular file, which should also fall through to the no-such-file refusal, or another stat error such as `ELOOP` from a self-referencing `loop.png` link, which should return `open: loop.png: not a media file.`. A version deleting the error-code check so every stat error falls through passes all in-scope cases, as does one listing only `ENOENT` and misrefusing the `ENOTDIR` target as not a media file.
Unreadable or looping media paths would get the wrong refusal wording, telling the caller a looping file is missing instead of not a media file, although no wrong tab opens because the missing-file refusal still stops the open.
