# fix(shell): complete file names in a remote shell from its remote workspace

**Complexity: 6/10** — ~110 added lines across 11 production files, 10 requirements, 18 test scenarios (p=6.50)

## Goal

The issue reads: "tab completion of file names in remote shells should be based on the remote workspace filesystem." Today a remote shell's `Tab` asks the host's synchronous completion, which lists directories with `readdirSync` on this machine. The remote shell's recorded directory is a path on the far host, so completion either finds nothing or, worse, offers the entries of a same-named local directory. This change makes path candidates in a remote shell come from the remote workspace over the tab's existing remote channel, and never from the local disk.

## Requirements

1. In a remote shell, the default filesystem-path completion (an argument such as `cat sr` + `Tab`) offers the entries of the matching directory in the remote workspace, resolved against the shell's recorded remote directory. ("should be based on the remote workspace filesystem")
2. In a remote shell, a sole remote directory match gains a trailing `/`, and a sole remote file match gains a trailing space, exactly as a local match does.
3. In a remote shell, the first word of a line offers enabled application command names together with remote path candidates, the same merge a local shell gets.
4. In a remote shell, a typed sub-path (`src/co` + `Tab`) lists the remote `src` directory, not the shell's own directory.
5. In a remote shell, hidden entries stay hidden unless the typed partial name starts with `.`, as locally.
6. In a remote shell, a directory the remote side cannot list — outside the workspace, missing, or the remote connection unavailable — offers no path candidates, and never falls back to local entries.
7. A local shell's completion is unchanged: same candidates, same local filesystem.
8. A disabled shell plugin's asynchronous completion answers the line and cursor unchanged with no matches, as the synchronous one does.
9. The wait for the remote listing does not count against the shell plugin's handler deadline, so a slow remote host cannot disable the plugin.
10. Calling the new capability without declaring it throws the host's usual undeclared-capability error.

## Design decisions

- Add an additive server capability, `completeLineAsync(line, cursor): Promise<CompletionResult>`, rather than changing `completeLine`. `completeLine` is synchronous in the v3 contract; widening its return to a promise would break every consumer and require an API bump. An additive capability leaves `TAB_PLUGIN_API_VERSION` at 3 (Assumption 4). The shell declares and uses the new capability instead of `completeLine`; `completeLine` stays for other plugins, unchanged.
- Make directory reading injectable in the completion feature: a `DirectoryReader` answers a directory's entry names and whether a named entry is a directory, or `undefined` when it cannot be read. The local reader keeps today's `readdirSync` plus `statSync` behaviour (symlinked directories still count as directories). `completeFilePath`, `pathCandidates`, `completeApplicationCommandName` and `completeCommandLine` take an optional reader that defaults to the local one, so every existing caller is unchanged.
- Prefetch, then complete synchronously. For a remote tab, the host reads the cursor the same way `completeCommandLine` does, resolves the token's directory with `splitToken` against the tab's recorded directory, lists that one directory over the remote channel, and then runs the ordinary synchronous completion with a reader that answers only that directory. Every other directory answers `undefined`, so nothing in a remote tab's completion can reach the local disk through the generic path fallback or first-word path candidates.
- List through `RemoteFileSystemPort.readDirectory(workspace, dir)` on a short-lived port, the same way `file read` in a remote tab opens one (`withRemoteTabPort`). Extract the port-opening part of `withRemoteTabPort` into `openRemoteTabPort` so both share it. Path containment stays the far side's job: a directory outside the workspace is refused there and becomes "no candidates".
- Exempt the remote wait from the handler deadline, as `dispatchLineWithOutput` does.
- Update the developer reference for the new capability: `src/plugins/documentation.test.ts` requires every capability to be documented and counted in `documentation/developer-documentation/tab-plugins.md`, and plugin guidance §12 requires the API changelog entry. This is the one documentation file outside `help/` and the user docs this fix touches.

## Preserved behavior

1. Local path completion keeps directories-only filtering and the trailing `/` on a sole directory; a regression would offer files after `cd`. Pinned by `src/completion/fs.test.ts` "keeps only directories when directoriesOnly is set and appends a slash to the unique match".
2. `completeLine` keeps completing against the answering shell's directory with the same arguments; a regression would complete against the selected tab instead. Pinned by `src/plugins/shell-capabilities.test.ts` "completes against the answering shell while another tab is selected" (its argument list gains a trailing `undefined` reader).
3. A disabled plugin's `completeLine` answers the line unchanged. Pinned by `src/plugins/shell-capabilities.test.ts` "answers with an empty result rather than calling through once the plugin has been disabled".
4. The shell rejects a malformed completion request. Pinned by `src/plugins/shell/activate.test.ts` "rejects a completion request that does not carry a line and a cursor".
5. `file read` and friends in a remote tab still offer no path candidates. Pinned by `src/completion/file-read.test.ts` existing remote-root cases.

## Assumptions

1. Completion is synchronous end to end today: `src/controller/completion.ts:13` "`export function complete(managers: Managers, text: string, cursor: number, label?: string): CompletionResult`".
2. The final fallback lists the local disk: `src/completion/fs.ts:18` "`entries = readdirSync(dir);`".
3. A remote tab's recorded directory is the far-side path zsh reports: `src/plugins/shell/activate.ts:168` "`capabilities.recordCwd(cwd);`", read back by `src/tab/manager.ts:77` "`workingDirOf(label: string): string`".
4. Additive capabilities keep the API integer: `src/plugins/api-capabilities.ts:8` "Additive changes keep this integer."
5. The remote port lists a directory as name and directory flag: `src/file-navigator/remote/port.ts:87` "`async readDirectory(root: string, relPath: string): Promise<FileNavigatorEntry[]>`" with `src/file-navigator/index.ts:9` "`export type FileNavigatorEntry = { name: string; dir: boolean };`".
6. A remote tab's channel, readiness and workspace come from `managers.remote`: `src/file-read/remote-tab-port.ts:14` "`const channel = managers.remote?.get(label);`".
7. Intent handlers may return promises, as `dispatch` does: `src/plugins/shell/activate.ts:177` "`capabilities.dispatchLineWithOutput(line)`".
8. Every capability must be documented and counted: `src/plugins/documentation.test.ts:61` "`The host supplies ${COUNT_WORDS[count]} capabilities:`".

## Existing functionality

1. `withRemoteTabPort` in `src/file-read/remote-tab-port.ts:8` opens and disposes a per-call `RemoteFileSystemPort`; its opening half becomes `openRemoteTabPort`.
2. `splitToken` in `src/completion/helpers.ts:26` resolves the token's directory; reused to pick the one directory to prefetch.
3. `readCompletionCursor` in `src/completion/cursor.ts` produces the same cursor `completeCommandLine` uses; reused before the prefetch.
4. `deadline.exempt` in `src/plugins/line-capabilities.ts:83` exempts a host wait from the plugin's deadline; reused for the remote listing.
5. `localReadRoot` in `src/file-read/tab-read.ts:8` already treats `tab.remote` as "no local root"; the same `tab.remote` test selects the remote path here.

## Implementation steps

Build command for every step: `$janissary/scripts/run.mjs check-diff` (run as `npm --silent run check:diff -- --quiet`).

1. **Injectable directory reading.** In `src/completion/fs.ts`, add the `DirectoryListing` and `DirectoryReader` types and a `readLocalDirectory` reader; give `completeFilePath` an optional `readDirectory` option defaulting to it, using the listing's names and its directory test instead of `readdirSync` and `isDir`. In `src/completion/candidates.ts`, `pathCandidates` takes an optional reader, reads the token's directory once, and uses that listing for both the matches and the directory suffix. `completeApplicationCommandName` (`src/completion/command-names.ts`) and `completeCommandLine` (`src/completion/index.ts`, new trailing optional parameter) pass the reader through to first-word candidates and the final path fallback. No behaviour changes.
2. **Remote listing.** In `src/file-read/remote-tab-port.ts`, extract `openRemoteTabPort(managers, label, prefix)` returning the port and workspace, or `undefined` when the channel, readiness or workspace is missing; `withRemoteTabPort` uses it. Add `src/completion/remote-directory.ts` with `readRemoteDirectory(managers, label, dir)`: opens a port, calls `readDirectory(workspace, dir)`, maps the entries to a `DirectoryListing`, answers `undefined` on unavailability or any rejection, and always disposes the port.
3. **Async host completion.** In `src/controller/completion.ts`, `complete` gains an optional trailing reader it passes to `completeCommandLine`. Add `completeInTab(managers, text, cursor, label)`: a local (or missing) tab returns `complete(...)` unchanged; a remote tab computes the cursor, resolves the token's directory against `workingDirOf`, awaits `readRemoteDirectory`, and returns `complete(...)` with a reader that answers that listing for that directory and `undefined` for every other.
4. **Capability.** Add `completeLineAsync` to `TabPluginCapabilityName` and the `CAPABILITIES` set (`src/plugins/api-capabilities.ts`), to `TabPluginServerCapabilities` (`src/plugins/api.ts`, with a two-line contract comment like its neighbours'), and implement it in `lineCapabilities` (`src/plugins/line-capabilities.ts`): disabled answers the unchanged line; otherwise `completeInTab` for the answering or origin tab, wrapped in `deadline.exempt` when a deadline exists. Add it to any typed capability fakes the typecheck flags.
5. **Shell.** In `src/plugins/shell/manifest.ts` replace `'completeLine'` with `'completeLineAsync'`; in `src/plugins/shell/activate.ts` the `complete` intent returns `capabilities.completeLineAsync(request.line, request.cursor)`, and the route comment names `completeLineAsync`.
6. **Specs and docs.** `product/specs/tab-completion.md` §5 and `product/specs/shell-tab.md` "Tab completion is the application's" gain the remote rule; `documentation/developer-documentation/tab-plugins.md` documents `completeLineAsync`, raises the server capability count to forty-nine in both places, and notes the addition in the capability history.

Example after the fix, in a remote shell whose zsh sits in `$workspace/app` on the far host:

```
cat sr⇥        →  cat src/
cat src/ma⇥    →  cat src/main.ts
cat ../../et⇥  →  (unchanged, no candidates — outside the workspace)
```

## Tests

- `src/completion/fs.test.ts`: `completeFilePath` with an injected reader completes from the listing, adds `/` for a listed directory and a space for a file, filters with `directoriesOnly` through the reader, hides dotfiles unless typed, and returns the line unchanged when the reader answers `undefined` (Requirements 2, 5, 6).
- `src/completion/remote-directory.test.ts` (new): maps far-side entries to a listing and disposes the port; answers `undefined` when the tab has no remote channel; answers `undefined` and disposes when the far side refuses (Requirement 6).
- `src/controller/completion.test.ts` (new): a remote tab completes a bare argument from the remote listing of its recorded directory (1), a sub-path asks for the sub-directory (4), the first word merges command names with remote paths (3), an unreadable remote directory gives no candidates even though the same path exists locally (6); a local tab never asks the remote reader and completes from the local disk (7).
- `src/plugins/shell-capabilities.test.ts`: `completeLineAsync` completes for the answering tab, answers unchanged when disabled (8), runs under `deadline.exempt` (9), and throws when undeclared (10).
- `src/plugins/shell/activate.test.ts`: the `complete` intent answers with `completeLineAsync`'s result for the line and cursor.

## Out of scope

- `~` expansion uses this machine's home directory; in a remote shell such a path lies outside the remote workspace and offers nothing.
- Application commands that complete paths with their own local rules (`files`, `edit`/`execute` runscript targets) keep their current behaviour in remote tabs.
- The core command bar's `complete` RPC and other plugins' `completeLine` are unchanged.

## Verification

Run `$janissary/scripts/run.mjs check-diff` (`npm --silent run check:diff -- --quiet`). Manual check: open `shell on <host>` against a reachable `janus serve` host, wait for the ready line, type `ls ` plus the first letters of a directory that exists only in the remote workspace and press `Tab`; the line completes to that directory with a trailing `/`. Then type the first letters of a directory that exists only in the local project root; the line stays unchanged with no picker. Before the fix, the first case does nothing and the second offers the local directory.
