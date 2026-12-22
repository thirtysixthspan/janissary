# State that a workspaced tab's tts clips live in its clone and go with it

**Complexity: 1/10** — 0 production lines and files, 6 spec requirements, no test scenarios (p=2.95)

## Goal

`help/tts.md`, `product/specs/tts.md`, and the tts sentence in `product/specs/state-directory.md` all say clips under `.janissary/tts/` are kept across launches and never swept. That only holds for a tab whose workspace is the project itself. A workspaced tab's root is its clone under `.janissary/workspace/<name>/`, so its default clip and any `--output` land inside that clone, and the clone is deleted when its last tab closes and at every launch. Correct the three documents so they say where a workspaced tab's clip lives and how long it lasts. This is a documentation fix only. Behavior is unchanged.

## Requirements

1. The Output section of `help/tts.md` limits "kept across launches and never swept" to a tab whose workspace is the project itself. Source: the backlog entry, "scope the sentence about clips under `.janissary/tts/` being kept across launches to a tab whose workspace is the project root".
2. The same section says a workspaced tab writes its default clip, and every `--output`, inside its workspace clone. Source: the backlog entry, "add that a workspaced tab writes its default clip, and every `--output`, inside its workspace clone".
3. The same section says that clip is removed with the clone when the last tab using it closes, and at the next launch. Source: the backlog entry, "so the clip is removed with the clone when the last tab using it closes and at the next launch".
4. The same section says a remote workspaced tab's clip goes when the remote server removes that clone. Source: the backlog entry, "a remote workspaced tab's clip goes when the remote server removes that clone".
5. The Output section of `product/specs/tts.md` makes the changes in requirements 1 to 4. Source: the backlog entry, "In `help/tts.md`'s Output section and `product/specs/tts.md`'s Output section".
6. The tts sentence in `product/specs/state-directory.md` names the project's own `.janissary/tts/` and links `[[workspaced-agent]]` for clone lifetime, while still saying those clips are kept across launches and never swept. Source: the backlog entry, "make the new sentence name the project's own `.janissary/tts/` and link `[[workspaced-agent]]` for clone lifetime", and canonical plan requirement 52, which requires `.janissary/tts/` to be listed as kept and never swept.

## Design decisions

- Correct the documents, not the behavior. The entry says that moving default clips under the project root would be a design change outside this fix (Assumption 1).
- Take the clone lifetime wording from `product/specs/workspaced-agent.md` rather than inventing it. A local clone is removed when its last referencing tab closes, and `.janissary/workspace/` is cleared at every launch (Assumption 2). The remote server removes a remote clone when its ssh session ends (Assumption 3).
- Keep the existing Output paragraphs and add one short scoped paragraph after the default-name text in each Output section. That leaves the rest of each section unchanged.
- In the spec, point to `[[workspaced-agent]]` for clone lifetime next to the existing `[[state-directory]]` link.

## Preserved behavior

1. The default clip path stays `.janissary/tts/tts-<YYYYMMDD-HHMMSS>.<format>` under the tab's workspace root. The documents must not suggest it moved under the project root. `src/tts/output-path.test.ts` pins `defaultTtsOutput` joining the root as given and must keep passing.

## Assumptions

1. `src/file-read/tab-read.ts:11` returns `tab?.workspaceDir ?? managers.tab.launchDir` from `localReadRoot`, and `src/tts/output-path.ts:8` sets `TTS_OUTPUT_DIRECTORY = path.join('.janissary', 'tts')`, which `defaultTtsOutput(root, format, now)` joins under that root.
2. `product/specs/workspaced-agent.md:227` says "**Every launch**: `.janissary/workspace/` is cleared before rendering.", and `product/specs/workspaced-agent.md:246` says "The clone is removed in the background only when the last referencing tab closes".
3. `product/specs/workspaced-agent.md:55` says "the remote server removes the clone when its ssh session ends", and `src/remote/filesystem/tts-operation.ts:71` runs `runTts(context.root, args, ...)` in the remote tab's workspace root.

## Existing functionality

1. `help/tts.md:24` ends the Output paragraph with "Clips there are kept across launches and never swept."; it is scoped here.
2. `product/specs/tts.md:49` ends with "Clips under `.janissary/tts/` are kept across launches and never swept; see [[state-directory]]."; it is scoped here.
3. `product/specs/state-directory.md:11` holds "Generated speech clips under `.janissary/tts/` (see [[tts]]) are durable project data too."; it gains the project's own root and the clone link.

## Implementation steps

1. In `help/tts.md`'s Output section, change the closing sentence of the first paragraph to say clips under the project's own `.janissary/tts/` are kept across launches and never swept. Then add a paragraph saying a workspaced tab writes its default clip and every `--output` inside its clone, so the clip goes with the clone when the last tab using it closes and at the next launch, and a remote workspaced tab's clip goes when the remote machine removes its clone at the end of the ssh session. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Make the same change in `product/specs/tts.md`'s Output section, linking `[[workspaced-agent]]` for clone lifetime. Build command: `$janissary/scripts/run.mjs check-diff`.
3. In `product/specs/state-directory.md`, make the tts sentence name the project's own `.janissary/tts/` and add that a workspaced tab's clips live in its clone and go with it (see [[workspaced-agent]]). Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only plan with no code changes, so there are no new tests. The documents are verified by reading them, and `src/tts/output-path.test.ts` keeps pinning the default path.

## Out of scope

- Any behavior change, such as writing default clips under the project root.
- The Agent tool and MCP tool sections that later subplans add to `help/tts.md` and `product/specs/tts.md`.
- User and developer documentation under `documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the Output sections of `help/tts.md` and `product/specs/tts.md` and the tts paragraph of `product/specs/state-directory.md`. Each must limit "kept across launches and never swept" to the project's own `.janissary/tts/`. Both Output sections must say a workspaced tab's default clip and `--output` live in its clone and go when the last tab using it closes and at the next launch, and that a remote clone's clip goes when the remote server removes the clone. The two specs must link `[[workspaced-agent]]`. If any document still promises an unscoped keep, or skips the remote case, the edit is incomplete.
