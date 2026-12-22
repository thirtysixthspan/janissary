# List tts text and tts file among the built-in tell grants in the roles help page

**Complexity: 1/10** — help-only edit with no production code, 4 requirements, 0 test scenarios (p=2.71)

## Goal

The roles help page lists what the built-in `tell` role grants beyond `ask`, but it leaves out `tts text` and `tts file`, which the TTS feature added to the `tell` grants. `help/tell.md` and the roles spec already list them. A reader of `help roles` should learn that a default `tell` agent can turn text into an audio file through a paid provider, so they can remove the grant if they want. This is a one-sentence help fix on the open TTS pull request.

## Requirements

1. In `help/roles.md`, the sentence that begins "`tell` grants all of those plus" names `tts text` and `tts file`, from the work item "Add tts text and tts file to the roles help page's list of what the built-in tell role grants".
2. The two commands sit after "applying a multi-file patch" and before "launching another agent with `subagent`", following the native command order, from the entry's proposal "placed after applying a multi-file patch to follow the vocabulary order".
3. The wording describes what the commands do in the same plain style as the rest of the list, and stays consistent with `help/tell.md`, which lists them as "tts text and tts file".
4. The page stays free of source paths, links, and image tags, from the proposal "Keep the page free of source paths, links, and image tags".

## Design decisions

- Phrase the addition as "speaking text or a text file into an audio file with `tts text` and `tts file`". The neighbouring items describe an action and then name the command, as in "launching another agent with `subagent`". `help/tts.md` says the command speaks "text or a UTF-8 text file into a WAV or MP3 file", so "audio file" matches it (see Assumption 3).
- Change only `help/roles.md`. The grants come from code that already includes the two commands, and the spec and `help/tell.md` already list them (Assumptions 1 and 2).

## Preserved behavior

1. The `help` command keeps rendering every command page, and the help parity checks keep passing. The regression to prevent is a help edit breaking the commands table or a page lookup. Representative test: the help table and page parity tests in `src/commands.test.ts`.
2. The built-in `tell` grants stay exactly as they are. The regression to prevent is the help fix drifting into a code change to the grant list. Representative test: the default role grant assertions in `src/plugins/roles/roles-file.test.ts`.

## Assumptions

1. `src/plugins/roles/default-roles.ts:66` grants `'web search', 'web fetch', 'tts text', 'tts file',` in the `tell` role's `commands`.
2. `src/plugins/roles/shared.ts:29` lists `'tts text',` in `NATIVE_ACP_COMMANDS` right after `'web fetch'`, which follows `'file patch'` and precedes `'roles list'` and `'subagent'`.
3. `help/tts.md:3` says "Speak text or a UTF-8 text file into a WAV or MP3 file through a configured provider".
4. `help/tell.md:26` lists "tts text and tts file" among the thirty-six commands the built-in `tell` role grants.

## Existing functionality

1. `help/tell.md:26` already gives the full `tell` grant list, including the two TTS commands, and is the wording to stay consistent with.
2. `product/specs/roles.md:72` already lists `tts text` and `tts file` among the extra `tell` grants, so no spec change is needed.

## Implementation steps

1. Edit the "Grant native commands to roles used by `ask` and `tell`" bullet in `help/roles.md`. After "applying a multi-file patch," insert "speaking text or a text file into an audio file with `tts text` and `tts file`,". The sentence then reads "... writing and editing workspace files, applying a multi-file patch, speaking text or a text file into an audio file with `tts text` and `tts file`, launching another agent with `subagent`, ...". Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a documentation-only change to a help page with no code changes, so it adds no tests. The existing help parity tests in `src/commands.test.ts` and the grant tests in `src/plugins/roles/roles-file.test.ts` must keep passing. Verify the page by reading it.

## Out of scope

- User and developer documentation under `documentation/`, which `update-documentation.md` owns.
- Any change to the default role grants, the native vocabulary, or the roles spec.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the `tell` sentence in `help/roles.md` beside the grant list in `help/tell.md` and the `tell` entry in `src/plugins/roles/default-roles.ts`. Every extra `tell` grant in code that `ask` lacks should appear in the roles help sentence, with `tts text` and `tts file` between the multi-file patch and `subagent`. A sentence that still omits either command, or places them out of the native order, means the edit is incomplete.
