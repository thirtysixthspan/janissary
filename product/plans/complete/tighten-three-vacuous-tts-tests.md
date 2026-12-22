# Tighten three tts tests whose key assertions cannot fail

**Complexity: 1/10** — 0 production lines or files, 3 requirements, 3 test scenarios (p=3.07)

## Goal

Three tests added with the `tts` command have titles that promise a behavior, but their key assertions pass whether or not the code has that behavior. `tts file -` is asserted to offer nothing against a root with no dash-named file, so the same empty result comes from the path completer or from the flag completer, which never answers at argument index 2. The decoded remote voice is compared by identity with a different object than the one passed in. And the remote-tab forwarding test asserts on its own `entryOf` fake, which nothing calls. This fix rewrites those assertions so each test fails when the behavior its title names is broken, as the plan in `product/plans/complete/tts-command-with-elevenlabs-provider.md` intends. It changes tests only.

## Requirements

1. `completes a file path that starts with a dash as a path` in `src/completion/tts.test.ts` asserts that `tts file -` completes to a dash-named file in the test root, and fails when `tts file`'s first argument is not routed to path completion ("assert that `tts file -` offers it, so path routing at argument index 2 in `completeTtsCommand` … is what makes the test pass").
2. `decodes a full command to exactly its keys and rebuilds the voice` in `src/remote/filesystem/tts-operation.test.ts` passes a voice object it keeps, asserts the decoded voice equals that object, and asserts it is not that same object, so it fails when decode passes the voice through by reference ("keep the voice object passed to `ttsOperation.decode` in a variable and assert `decoded.voice` equals it but is not the same object").
3. `forwards a remote tab whose entry is gone rather than running locally` in `src/mcp/tts-executor.test.ts` no longer asserts on its own `entryOf` fake, and asserts instead that the executor forwarded through `withRemoteTabPort` with the managers, the tab label `claude`, and the prefix `tts` ("replace it with one that the executor really consults, such as `mocks.withRemoteTabPort` being called with the tab label and prefix `tts`").

## Design decisions

- Add one file, `-intro.txt`, to the completion test root in `beforeAll`. It is the only root entry starting with `-`, so `tts file -` completes it in full to `tts file -intro.txt `, while the existing `tts file no` and `notes/` cases still see only their own matches ([Assumption 1](#assumptions)).
- Assert the completed `newInput` and the single match, not just a non-empty result, so the test pins that the candidate came from the filesystem.
- Drop the unused `remote: { entryOf: vi.fn() }` member from the executor test's `managersWith` fake once the assertion goes, because nothing reads it: the real `withRemoteTabPort`, the only code that consults the remote entry, is mocked in that file ([Assumption 3](#assumptions)). Leaving it would suggest the executor consults it.
- Make no production change. Each test is tightened against the code as it stands, and a mutation check per test shows it can now fail.

## Preserved behavior

1. `tts file`'s path still completes against the root, pinned by `completes the file path and the output value against the root` in `src/completion/tts.test.ts`; the new dash-named fixture must not add a match to `tts file no`.
2. Decoding still drops unknown keys and omits absent optional fields, pinned by `drops an unknown key and omits absent optional fields` in `src/remote/filesystem/tts-operation.test.ts`.
3. A remote caller is still forwarded through `speak` with its ok flag mapped, pinned by `forwards a remote caller through speak and maps ok %j` in `src/mcp/tts-executor.test.ts`.

## Assumptions

1. `completeUnusedFlag` at `src/completion/arguments.ts:9` answers only when `cursor.argumentIndex >= 3`, so at argument index 2 a dash word gets no flags either way; only a dash-named file tells the two routes apart.
2. `requireVoice` at `src/remote/filesystem/tts-operation.ts:36` returns a fresh object (`'id' in value ? { id: value.id } : { name: value.name }`), so the identity assertion passes today.
3. `speakRemotely` at `src/mcp/tts-executor.ts:16` calls `withRemoteTabPort(managers, label, 'tts', …)`, and the executor never reads `managers.remote`; the gone entry is handled inside `withRemoteTabPort` at `src/file-read/remote-tab-port.ts:28` (`if (!opened) return REMOTE_UNAVAILABLE;`).

## Existing functionality

1. The completion test's `beforeAll` fixture at `src/completion/tts.test.ts:18` (`root = mkdtempSync(...)`) is extended with the new file.
2. The `withRemoteTabPort` call assertion at `src/mcp/tts-executor.test.ts:126` (`toHaveBeenCalledWith(managers, 'claude', 'tts', expect.any(Function))`) is the form reused for requirement 3.

## Implementation steps

1. In `src/completion/tts.test.ts`, write `-intro.txt` into the root in `beforeAll` and change the dash test to assert `tts file -` gives `newInput` `tts file -intro.txt ` and matches `['-intro.txt']`. Build command: `$janissary/scripts/run.mjs check-diff`.
2. In `src/remote/filesystem/tts-operation.test.ts`, hold the passed voice in a variable and assert `decoded.voice` equals it and is not it. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `src/mcp/tts-executor.test.ts`, replace the `entryOf` assertion with the `withRemoteTabPort` call assertion and drop the unused `remote` member from `managersWith`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/completion/tts.test.ts`: `completes a file path that starts with a dash as a path` (requirement 1).
- `src/remote/filesystem/tts-operation.test.ts`: `decodes a full command to exactly its keys and rebuilds the voice` (requirement 2).
- `src/mcp/tts-executor.test.ts`: `forwards a remote tab whose entry is gone rather than running locally` (requirement 3).
- Mutation checks, each restored afterwards: deleting the `subcommand === 'file' && argumentIndex === 2` line in `src/completion/tts.ts` fails requirement 1's test; making `requireVoice` return `value` fails requirement 2's test; changing the `'tts'` prefix in `speakRemotely` fails requirement 3's test.

## Out of scope

- Any production change to the three modules.
- The other entry in `product/backlog/pull-request.md`.
- Spec changes: `product/specs/tab-completion.md` already says "the first word after `tts file` is always the path", and `product/specs/tts.md` already says a remote tab's `tts` "never falls back to the local machine".

## Verification

Run `$janissary/scripts/run.mjs check-diff`; it must pass. Then apply each mutation from the Tests section in turn, run `npx vitest run` on that test file, confirm the named test fails, restore the source, and confirm `git diff` shows no change under `src/completion/tts.ts`, `src/remote/filesystem/tts-operation.ts`, or `src/mcp/tts-executor.ts`.
