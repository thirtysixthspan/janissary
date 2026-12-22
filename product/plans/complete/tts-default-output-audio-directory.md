# fix(tts): write default clips under audio/ in the workspace

**Complexity: 3/10** — ~2 added lines, 2 files edited, 7 requirements, 12 scenarios (p=4.70).

## Goal

A `tts` call with no `--output`, typed or through the MCP tool, currently writes its clip to `.janissary/tts/` under the workspace. In a workspaced tab `.janissary` is not writable, so the default destination fails. Move the default to `audio/` at the workspace root, creating the directory when missing, so speech lands in an ordinary writable workspace folder.

## Requirements

1. The default `tts` output is `audio/tts-<YYYYMMDD-HHMMSS>.<format>` under the workspace root, for the typed command (`tts text`, `tts file`) and the `tts` MCP tool, on a local host and a far-side remote host alike, since all of them call `runTts` with the workspace root.
2. The `audio/` directory is created when missing before the clip is written.
3. The default file name keeps the local-time stamp, the format extension, and the `-2`, `-3`, … suffixes added while a name is taken, counting only names of the same format.
4. A typed `--output` (MCP `output`) keeps its current resolution and refusals, including the protected-file refusal for a path under `.janissary/`.
5. A failure to create `audio/` or write the clip resolves as the `file write` reason line naming the default file's workspace-relative path, for example `The destination already exists; choose overwrite or another name: audio/<file>.` when `audio` is a regular file.
6. The default target is still confined: an `audio/` that is, or becomes, a symlink leading outside the workspace is refused with `Outside the workspace: audio/<file>.` and nothing is written.
7. Existing clips under `.janissary/tts/` are left in place; nothing sweeps them.

## Design decisions

- Change only `TTS_OUTPUT_DIRECTORY` in `src/tts/output-path.ts`. `defaultTtsOutput` and `writeTtsClip` both read it, so the typed command, the MCP tool, and the far-side executor all move together with no call-site changes.
- Keep `defaultTarget`'s `createRequestedTargetCheck` in `src/tts/write-clip.ts`. It already confines the generated path to the root and re-checks it after directory creation; the protected-segment rule is only needed for a user-typed path, which still goes through `resolveTtsOutput`.
- Rely on `writeTtsClip`'s existing `mkdirSync(path.dirname(planned.path), { recursive: true })` for requirement 2 rather than adding directory creation to `defaultTtsOutput`, which stays a pure name chooser with no side effects.
- Update the MCP `output` field description in `src/mcp/tts-tool.ts` so the advertised schema no longer names the old directory.

## Preserved behavior

1. A typed `--output` under the state directory is still refused: `src/tts/output-path.test.ts` "refuses a typed path under the Janissary state directory" pins `Protected file: .janissary/tts/a.wav.` and guards against dropping the protected-segment rule from the typed path.
2. Collision suffixing still works: `src/tts/output-path.test.ts` "inserts -2 and then -3 before the extension while the name is taken" guards against overwriting an existing clip.
3. The default target is re-checked after its directory is created: `src/tts/write-clip.test.ts` "refuses a default target whose audio is swapped for an outside symlink while it is created" guards against writing through a link swapped in mid-call.
4. A missing `--output` parent directory is still created: `src/tts/write-clip.test.ts` "writes an --output target into a nested missing directory" guards against breaking typed output while changing the default.
5. The MCP schema stays strict: `src/mcp/tts-tool.test.ts` "refuses unknown fields" guards against admitting a `play` field or other undeclared field.

## Assumptions

1. `src/tts/output-path.ts:8` `export const TTS_OUTPUT_DIRECTORY = path.join('.janissary', 'tts');` is the single definition of the default directory.
2. `src/tts/write-clip.ts:51` `mkdirSync(path.dirname(planned.path), { recursive: true })` already creates the default target's parent directory.
3. `src/mcp/tts-tool.ts:55` `"…Defaults to a new file under .janissary/tts/."` is the only schema text naming the default directory.
4. `product/specs/tts.md:53`, `product/specs/state-directory.md:11`, and `help/tts.md:24,44` are the only documents naming the old default.
5. The root passed to `runTts` is the workspace root on every path: local tab, remote tab, MCP caller, and delegated child, per `product/specs/tts.md:55,95`.

## Existing functionality

1. `src/tts/write-clip.ts:41` `writeTtsClip` already checks the target, creates its directory, re-checks, and writes atomically; only the directory name it is handed changes.
2. `src/tts/output-path.ts:44` `defaultTtsOutput` already builds the stamped name and suffixes collisions; only its directory constant changes.
3. `src/tts/output-path.ts:30` `resolveTtsOutput` already handles typed paths and their protected-file refusal; it is untouched.

## Implementation steps

1. In `src/tts/output-path.ts`, set `TTS_OUTPUT_DIRECTORY` to `'audio'`. Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/tts-tool.ts`, change the `output` description to say the default is a new file under `audio/`. Run `$janissary/scripts/run.mjs check-diff`.
3. Update `src/tts/output-path.test.ts`, `src/tts/write-clip.test.ts`, and `src/tts/run.test.ts` for the new default directory, as listed in Tests. Run `$janissary/scripts/run.mjs check-diff`.
4. Update `product/specs/tts.md` § Output, `product/specs/state-directory.md`, and `help/tts.md` for the new default and the kept old clips. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/tts/output-path.test.ts` (requirements 1, 3, 4): `defaultTtsOutput` names a stamped wav and mp3 under `audio/`, zero-pads the stamp, adds `-2`/`-3` while names are taken, counts only the same format as taken, and creates no directory. `TTS_OUTPUT_DIRECTORY` is `'audio'`. The typed-path protected-file refusal stays.
- `src/tts/write-clip.test.ts` (requirements 2, 5, 6): the default target creates `audio/` and writes the clip there; an `audio/` symlink to an outside directory is refused; an `audio/` swapped for an outside symlink during directory creation is refused with `atomicWriteFile` never called; a regular file at `audio` returns the destination-exists reason line naming `audio/<file>`.
- `src/tts/run.test.ts` (requirements 1, 2, 5, 6): the success `Wrote <root>/audio/<file>` line, the no-directory assertions after provider failures and aborts, the symlink-swap refusal, and the destination-exists failure line.

## Out of scope

- Migrating or deleting existing clips under `.janissary/tts/`.
- Sweeping or clearing `audio/`.
- Changing `--output`/`output` handling.
- Changing the clip name stem or format inference.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a scratch project, run `tts text Welcome to the demo.` and confirm the output is `Wrote <project>/audio/tts-<timestamp>.wav (<n> s).` and the file exists under a newly created `audio/` directory; a line naming `.janissary/tts`, a missing directory, or a failure line shows the change is incomplete.
