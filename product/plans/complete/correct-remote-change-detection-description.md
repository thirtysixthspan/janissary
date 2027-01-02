# Correct the remote change detection description

**Complexity: 1/10** — 0 production lines or files, 3 requirements, 3 scenarios (p=3.07)

## Goal

Correct pull request 2898's description so it no longer presents the shared local file stamp as the remote copy's change test. The description of the open-media-tabs change says what counts as changed is one shared stamp of size, modification time, device and inode, and that a remote file which changes while being copied is refused with its earlier local copy intact. In the code the shared stamp decides whether the file a tab holds changed, while the remote copy decides from size and modification time alone: a same-size remote replacement with its modification time preserved is treated as unchanged, and a same-size preserved-modification-time change during copying is not refused. The fix states that basis plainly in the description and in the matching spec, without changing any behavior.

## Requirements

1. The description distinguishes the shared stamp, which applies to the file a media tab holds, from the remote copy decision, which compares only size and modification time. Source: the recorded backlog entry naming this overclaim.
2. The description states the remote limits that follow: a same-size remote replacement with its modification time preserved reuses the cached copy as unchanged, and a change during copying is refused only when a later chunk disagrees on size or modification time, arrives empty, or overruns the reported end. Source: the same entry.
3. The remote paragraph of `product/specs/mcp-server.md` defines an unchanged or changed remote media file, and a changed-while-copying refusal, on that same size-and-modification-time basis. Source: the same entry, and Step 5 of the work task requiring the spec section to match.

## Design decisions

- Correct the description rather than the code. The settled design for the remote copy is a size-and-modification-time comparison in `copyRemoteMedia`, and the chunk reply carries no device, inode or content identity to compare against, so weakening the description's guarantee to the code's basis is the remedy this entry names.
- Scope the shared stamp claim to the file a tab holds. The device-and-inode stamp in `src/plugins/files.ts` still decides refresh for a local file, and for a remote file it decides against the untouched local cache copy when a recopy is skipped.
- Apply the description correction only after the commit is pushed, per Step 8 of the work task, changing only the paragraphs that state the stamp, the remote recopy behaviour and the changed-while-copying refusal, and leaving every other paragraph exactly as written. The corrected paragraphs carry no change-set statistics or commit references.

## Preserved behavior

1. A same-size local replacement preserving modification time still refreshes its tab through the new inode. Pinned by `refreshes when a same-size replacement preserves the modification time` in `src/plugins/files.test.ts`.
2. An unchanged remote media file still sends one chunk request and copies nothing further, and a cached copy whose size differs is still recopied. Pinned by `sends exactly one chunk request and reloads nothing when an unchanged remote file opens again` in `src/remote/mcp-relay.test.ts` and `recopies when the cached copy matches the modification time but not the size` in `src/mcp/file/remote-media.test.ts`.
3. A remote file whose size or modification time changes midway through copying is still refused with its earlier copy intact. Pinned by the midway change cases in `src/mcp/file/remote-media.test.ts`.

## Assumptions

1. The remote chunk reply carries only content, size and modification time, at `src/remote/filesystem/read-file-chunk-operation.ts:30`, `modified: Math.round(stats.mtimeMs)`, with no device, inode or content identity.
2. The cached-copy check compares only destination size and truncated modification time, at `src/mcp/file/remote-media.ts:46`, `cachedCopyMatches`.
3. The mid-copy check compares only size, truncated modification time, an empty reply and overrunning the reported end, at `src/mcp/file/remote-media.ts:23`, `chunkDisagrees`.
4. The shared stamp records size, modification time rounded to whole milliseconds, device and inode, and `sameFileStamp` requires every field to match, at `src/plugins/files.ts:58`, `export type FileStamp`, and `src/plugins/files.ts:79`, `sameFileStamp`.

## Existing functionality

1. `cachedCopyMatches` in `src/mcp/file/remote-media.ts:46` is the one comparison that decides whether a cached remote copy is reused, and the corrected wording describes it.
2. `chunkDisagrees` in `src/mcp/file/remote-media.ts:23` is the one comparison that refuses a copy whose later chunks disagree, and the corrected wording describes it.
3. `FileStamp` and `sameFileStamp` in `src/plugins/files.ts:58` and `src/plugins/files.ts:79` are the shared stamp the description already names for the file a tab holds, kept in scope there.

## Implementation steps

1. Update the remote paragraph of `product/specs/mcp-server.md` so reopening, recopying and changed-while-copying are defined by the size-and-modification-time basis the code uses, and state that a same-size preserved-modification-time remote replacement counts as unchanged for the copy. Build and check with `$janissary/scripts/run.mjs check-diff`.
2. After the commit is pushed, correct the pull request description paragraphs that present the shared stamp as the remote change test, state the remote basis and its same-size preserved-modification-time limits, and leave every other paragraph unchanged. This step runs only at publication, per Step 8 of the work task.

## Tests

This is a documentation-only plan with no code changes, so it adds no tests. Verification is by reading the spec section and the revised description against `src/mcp/file/remote-media.ts`, `src/remote/filesystem/read-file-chunk-operation.ts` and `src/plugins/files.ts`, and by running the diff check so the preserved behaviour tests named above keep passing on the unchanged code.

## Out of scope

- Changing the remote copy, the chunk reply or the local stamp so a same-size preserved-modification-time remote replacement is detected. That widens the settled remote design and is not what this entry asks for.
- The other recorded entries in `product/backlog/pull-request.md`.
- User and developer documentation, which is owned by `update-documentation.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then read the remote paragraph of `product/specs/mcp-server.md` and the corrected description paragraphs against `cachedCopyMatches` at `src/mcp/file/remote-media.ts:46` and `chunkDisagrees` at `src/mcp/file/remote-media.ts:23`: neither text may claim device-, inode- or content-based detection for the remote copy, and each must name size and modification time as its basis. An edit that still promises a same-size preserved-modification-time remote replacement refreshes, or that every mid-copy change is refused, is a failure.
