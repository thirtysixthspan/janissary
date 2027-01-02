# Refuse a remote media link to a protected file

**Complexity: 3/10** — ~25 added production lines, 1 production file, 6 requirements, 9 scenarios (p=4.83)

## Goal

A remote MCP `open` of a media file reached through a symlink whose real target is a protected location (`.git` or `.janissary` state) must be refused before any bytes are copied into the local cache, answering the protected refusal and opening nothing. Today the near side refuses protected segments only in the requested spelling and the far-side chunk reader checks only containment and secrets, so `clip.mp4 -> .git/config` or `clip.mp4 -> .janissary/opencode-token` in a remote workspace is copied chunk by chunk and opened as media, breaking the canonical protected-location rule in `product/specs/mcp-server.md` that the local route already enforces.

## Requirements

1. A remote media open whose canonical target, relative to the caller's remote root, contains a `.git` segment is refused with `Protected file: <path as sent>.` before any chunk bytes are read, copied or published, and opens nothing. Source: the recorded entry, "protected content can be copied into the local cache despite the protected-location refusal".
2. The same refusal applies when the canonical target contains a `.janissary` segment that is Janissary state, not a workspace clone (requirement 3), including a direct protected path sent to the chunk reader.
3. A file inside a `.janissary/workspace/<clone>/` directory under the served root still reads normally through the chunk reader, directly and through a link whose canonical target is inside such a clone. Source: the canonical plan's clone allowance, a delegated child's own clone lives under `.janissary`, and its chunk-reader tests list a file inside a clone under `.janissary` reading normally.
4. A link from inside such a clone to a protected target inside that clone (its `.git` or its own `.janissary`) is refused as in requirements 1 and 2, judged relative to the clone.
5. Existing answers are unchanged otherwise: containment and secret refusals (direct and through a link), a link to a regular in-workspace file, missing and non-regular targets, chunk contents and metadata, and every local route answer.
6. `product/specs/remote-server.md`'s version-58 chunk paragraph and `product/specs/mcp-server.md`'s remote-media paragraphs state the canonical protected refusal and the clone allowance, replacing the blanket claim that a file under `.janissary` reads normally.

## Design decisions

- Fix locus is the far side, in `src/remote/filesystem/read-file-chunk-operation.ts`, not the near side. The near side in `resolveRemoteFileTarget` and `copyRemoteMedia` cannot canonicalize a remote symlink, because the target does not exist on this machine; the far side is the location the tools actually inspect, which is where `product/specs/mcp-server.md` applies the protected rule. The near-side lexical refusal stays as the first gate and is unchanged.
- Compose the protected check after `createRequestedTargetCheck` in the chunk reader, on the canonical target relative to the canonical served root, so the existing containment and secret refusals keep their exact answers, order and text. The protected refusal reuses the operation's existing `${failure}: ${args.path}.` composition, answering `Protected file: <path as sent>.` like the far-side secret refusal, and the near side propagates it unchanged today.
- Reconcile the two settled rules by stripping exactly one leading `.janissary/workspace/<clone>` prefix from the canonical relative path before applying `checkProtectedPath` to the rest, where the clone segment itself folded is neither `.git` nor `.janissary`. This preserves the canonical plan's `.janissary`-clone allowance for a projected child's mapped clone files while refusing `.git`, Janissary state, and any protected segment inside the clone, judged from the clone root the caller actually sees. A blanket far-side `checkProtectedPath` on the requested or canonical spelling is rejected: it would break requirement 3 and the projected-child media route.
- Canonicalize a missing leaf by its nearest existing ancestor plus the remaining segments, the same walk the requested-target check and `canonicalTarget` already use, so a missing target under a protected link or directory is classified by its real location and still answers `no such file` from the open when no protected segment governs. Non-missing canonicalization failures never reach this check, because the requested-target check ahead of it already answers outside for them.
- No protocol change and no new argument: the chunk operation's shape is unchanged, a refusal is an error reply exactly as a secret refusal is today, so the version-58 handshake and peers are untouched.

## Preserved behavior

1. A link to a regular in-workspace file is read with its target bytes and metadata. Pinned by `answers a link to a regular in-workspace file with its target bytes and metadata` in `src/remote/filesystem/read-file-chunk-operation.test.ts`.
2. A file inside a clone under `.janissary` reads normally. Pinned by `reads a file inside a clone under .janissary normally` in `src/remote/filesystem/read-file-chunk-operation.test.ts`.
3. A secret file by its own path and through a link is refused reading no bytes. Pinned by `refuses a secret file by its own path and through a link, reading no bytes` in `src/remote/filesystem/read-file-chunk-operation.test.ts`.
4. A local link that resolves to a protected path inside the root is refused as protected with no body read. Pinned by `refuses a link that resolves to a protected path inside the root (%s)` in `src/mcp/file/target.test.ts`.
5. A refused remote copy propagates the far-side rejection and publishes nothing, leaving any earlier cached copy intact. Pinned by `rejects with a missing file refusal text unchanged and publishes nothing` in `src/mcp/file/remote-media.test.ts`.

## Assumptions

1. The near-side remote target check is lexical only, at `src/mcp/file/target.ts:34`, `export function resolveRemoteFileTarget(root: string, requested: string): RemoteFileTarget`, refusing protected segments in the requested spelling at line 40.
2. The local route refuses a link by its canonical target, at `src/mcp/file/target.ts:95`, `checkProtectedPath(path.relative(realRoot, realTarget))`.
3. The chunk reader's only check today is containment and secrets, at `src/remote/filesystem/read-file-chunk-operation.ts:15`, `const failure = createRequestedTargetCheck(context.root)(args.path);`.
4. The spec applies protected rules to the inspected location, at `product/specs/mcp-server.md:99`, `Containment, secret, and protected-path rules are applied to the location the tools actually inspect`.
5. The canonical plan keeps the clone allowance on the remote host, at `product/plans/complete/open-media-tabs-over-mcp.md:45`, `The remote host does not use it, because it also refuses anything under \`.janissary\`, and a delegated child's own clone lives there`, and lists the clone case among the chunk tests at line 139.
6. A projected child's file tools are rooted at its clone only when that clone lies inside the served workspace, at `src/mcp/file/executor.ts:81`, `!navigatorServesRoot(managers.remote.workspaceOf(tab.label), child.directory)`, and at `src/mcp/remote-file-port.ts:25`, `: child.directory;`, so its mapped far-side path carries the `.janissary/workspace/<clone>/` prefix the allowance strips.
7. Protected segments are matched case-folded, at `src/file/read/policy.ts:111`, `PROTECTED_SEGMENTS.has(foldCase(segment))`, so the prefix strip compares folded segments the same way.

## Existing functionality

1. `createRequestedTargetCheck` in `src/file/read/policy.ts` already canonicalizes the requested target for containment and secrets, including a missing leaf by its nearest existing ancestor; the fix composes after it and reuses that line for its own canonical walk.
2. `checkProtectedPath` in `src/file/read/policy.ts` already defines the protected `.git` and `.janissary` segment rule on a relative path; the fix applies it to the canonical relative path, as the local route does.
3. `canonicalPath` in `src/file/read/canonical.ts` is the one canonicalization (`realpathSync.native`) every route shares.
4. `copyRemoteMedia` in `src/mcp/file/remote-media.ts` already propagates a port rejection uncaught and publishes nothing on it, and `openRemoteMediaFile` in `src/mcp/file/executor.ts` already answers that error text as the call's error, so no near-side wiring changes.
5. The descriptor test workspace in `src/remote/filesystem/descriptor-test-workspace.ts` already builds real files and symlinks under a temporary root for the chunk operation tests.

## Implementation steps

In `src/remote/filesystem/read-file-chunk-operation.ts`, add a private canonical-protected check beside `readFileChunk`: canonicalize the target (nearest existing ancestor plus remaining segments for a missing leaf), take its path relative to the canonical root, strip exactly one leading `.janissary/workspace/<clone>` prefix when the folded clone segment is neither `.git` nor `.janissary`, and answer `checkProtectedPath` on the remainder; compose it after `createRequestedTargetCheck` so containment and secret answers are unchanged and a protected canonical target throws `Protected file: <path as sent>.` before the file is opened. Build and check with `$janissary/scripts/run.mjs check-diff`.

Update `product/specs/remote-server.md`'s version-58 paragraph and the remote-media sentences of `product/specs/mcp-server.md` to state that a canonical protected target is refused before any bytes cross, that a file inside a `.janissary/workspace/<clone>` clone reads normally, and that a protected target inside such a clone is refused relative to the clone. Build and check with `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/remote/filesystem/read-file-chunk-operation.test.ts`: a link `clip.mp4 -> .git/config` and the direct `.git/config` path are refused `Protected file: <path>.` reading no bytes (requirement 1, rejecting a spelling-only check); a link to `.janissary/opencode-token` is refused the same way, and a `.janissary/workspace/.git/config` path, whose clone segment is itself protected, is refused rather than stripped into allowance (requirement 2); a link inside `.janissary/workspace/clone/` to that clone's `.git/config` is refused judged from the clone (requirement 4); a link at the root to a regular file inside `.janissary/workspace/clone/` answers its target bytes and metadata (requirement 3 through a link, where the existing direct-path case alone would pass even if every link into a clone were refused). On today's code the refusal cases answer the protected bytes instead, so they fail before the fix.
- Preserved behavior entries 1–5 above keep passing unchanged through the same files.

## Out of scope

- The whole-file remote editor and file-navigator read routes, where reading protected files stays allowed as the mutation-only rule has always held; only the new MCP media chunk route gains the canonical protected refusal this entry names.
- Any change to the near-side lexical refusal, the local route, the chunk protocol shape or version, or the cache-copy comparison.
- Closing the check-then-open race beyond the secret check's existing pattern on this operation; each chunk request re-checks before it opens.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Concrete check: in a remote-served workspace containing `clip.mp4` as a symlink to `.git/config`, a remote harness calls `open` on `clip.mp4`. Expected: an error answer `Protected file: clip.mp4.` (the path as sent to the far side), no chunk bytes in the local cache, and no media tab. The failure this guards against is protected bytes copied and opened as media. The chunk-operation cases above pin the same interaction against a real filesystem with symlinks, without a scratch instance.
