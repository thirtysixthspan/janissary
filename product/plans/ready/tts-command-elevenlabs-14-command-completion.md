# Add command-bar completion for `tts`

**Complexity: 6/10** — 8 requirements, 18 test scenarios, 3 edited files, ~60 added lines (p=5.75)

## Goal

The command bar completes `web` lines with their subcommands, the flags not yet used, and flag values. This subplan gives `tts` the same help. It offers the `text` and `file` subcommands, the flags not yet used, the `--provider` and `--format` values, and paths against the read root for the `tts file` path and the `--output` value in a local tab.

This is subplan 14 of 19 decomposed from `product/plans/complete/tts-command-with-elevenlabs-provider.md`. It depends on `tts-command-elevenlabs-6-provider-registry.md` for `ttsProviderRegistry.providerNames()` in `src/tts/providers/default-registry.ts`. It also depends on `tts-command-elevenlabs-13-typed-command-and-help.md`, which registers the `tts` command and its builtin `tts` settings row and creates `product/specs/tts.md`. Both must land first.

## Requirements

1. At the first argument, `tts` completes to `text` and `file`. Each is offered only while `policy.allows` is true for `tts text` or `tts file`. (Source requirement 44.)
2. A word starting with `-` after the text or the path completes to the flags not yet used. The flags are `--provider`, `--model`, `--voice-name`, `--voice-id`, `--format`, `--output`, and `--play`. A `-` word directly after `tts text` or `tts file` gets no flag candidates: for `text` it gets nothing, and for `file` it is the path (requirement 4). (Source requirement 44.)
3. Once `--voice-name` or `--voice-id` appears anywhere after the subcommand, neither voice flag is offered again. The used one counts as used, and the other is hidden. (Source requirement 44.)
4. After `--provider`, the candidates are `auto` and every name from `ttsProviderRegistry.providerNames()`. After `--format`, the candidates are `wav` and `mp3`. (Source requirement 44.)
5. The `tts file` path is the word at argument index 2. That word and the word after `--output` complete to file and directory names against the local tab's read root. A remote tab gets no path candidates there, as `file read` gets none. (Source requirement 44.)
6. These get no candidates: every word of the text, the values of `--model` and `--voice-id`, and every word of a `--voice-name` value unless it starts with `-`. No `tts` line falls through to the generic filesystem completion. That includes an unknown subcommand such as `tts speak x`, and any `tts` line in a remote tab. (Source UI design 3.)
7. A subcommand that the policy disallows is not offered, and every word after it gets no candidates. (Source requirement 44.)
8. `product/specs/tts.md` gains its Completion section. `product/specs/tab-completion.md` gains a `TTS command` rule beside the `Web command` rule. (Source requirement 51, completion half; architecture principle 10.)

## Design decisions

- `src/completion/file-read.ts` exports its existing `completePathArgument(cursor, root)` without other changes. `tts` then reuses the root-relative path completion and its rule that an undefined root offers nothing. See [Assumption 1](#assumptions).
- `src/completion/web.ts` exports its existing `completeUnusedFlag(cursor, flags)` without other changes. That helper already offers flags only when the token starts with `-` and `argumentIndex >= 3`, and it treats any flag in `preceding.slice(2)` as used. Those are the "after the text or path" rule and the used-flag rule `tts` needs. See [Assumption 2](#assumptions).
- A new `src/completion/tts.ts` exports `completeTtsCommand(cursor: CompletionCursor, root: string | undefined, policy: CompletionPolicy = ALL_ENABLED_POLICY): CompletionResult | null`, modeled on `completeWebCommand` in `src/completion/web.ts`. Its module constants are `TTS_SUBCOMMANDS = ['text', 'file']`, the seven flags `TTS_FLAGS`, and `FORMAT_VALUES = ['wav', 'mp3']`. Its behavior, in order:
  - It returns `null` when `cursor.command !== 'tts'`.
  - At `argumentIndex === 1` it completes the token through `completeWord` against the subcommands whose `tts text` or `tts file` line the policy allows, as `completeWebCommand` does for `web search` and `web fetch`.
  - It reads the subcommand as `preceding[1]?.toLowerCase()`, as `completeWebCommand` and the parser do. A subcommand other than `text` or `file`, or one the policy disallows, returns `unchanged(cursor)`.
  - For `file` at `argumentIndex === 2`, it returns `completePathArgument(cursor, root)`, even when the token starts with `-`.
  - Otherwise it checks the previous word, `preceding.at(-1)`, matched exactly as the parser matches flags. After `--provider` it gives the provider candidates. After `--format` it gives `FORMAT_VALUES`. After `--output` it gives `completePathArgument(cursor, root)`. After `--model`, `--voice-id`, or `--voice-name` it returns `unchanged(cursor)`.
  - Anything else goes to `completeUnusedFlag(cursor, flags)`. `flags` is `TTS_FLAGS` without `--voice-id` when `--voice-name` is in `preceding.slice(2)`, and without `--voice-name` when `--voice-id` is. `completeUnusedFlag` then drops the used voice flag too.
  - `--play` takes no value, so the word after it follows that last rule: a `-` word gets flags and any other word gets nothing.
  - The parser reads the text as every word before the first `--` word (`tts-command-elevenlabs-7-command-parser.md`). No text word can match a flag, so the text needs no separate handling.

  See [Assumption 2](#assumptions) and [Assumption 3](#assumptions).
- Provider candidates are `['auto', ...ttsProviderRegistry.providerNames()]`, imported from `../tts/providers/default-registry.js`, the way `completeSearchArgument` uses `webSearchProviderNames()`. `providerNames()` lists manifest ids and activates nothing, and it includes a provider disabled for this process, as web completion does. See [Assumption 4](#assumptions).
- `src/completion/index.ts` imports `completeTtsCommand` from `./tts.js`. It adds `completeTtsCommand(cursor, fileReadRoot, policy) ??` directly after `completeWebCommand(cursor, policy) ??` in `completeCommandLine`. It also adds a `tts` bullet after the `web` bullet in the doc comment above `completeCommandLine`. No earlier completer claims a `tts` line: `completeApplicationCommandName` runs only at argument index 0, and the others check their own command word. See [Assumption 5](#assumptions).
- `fileReadRoot` needs no new plumbing. `complete` in `src/controller/completion.ts` already passes `localReadRoot(managers, tab.label)`. That is the tab's `workspaceDir`, or `managers.tab.launchDir` when the tab has none, and `undefined` for a remote tab. So `tts` paths complete against the same root that `tts file` and `--output` resolve against, and a remote tab gets no paths. `completeInTab` passes a remote directory reader only to the fallback `completeFilePath`, which a `tts` line never reaches. See [Assumption 6](#assumptions).
- The policy names checked are `tts text` and `tts file`. Until `tts-command-elevenlabs-15-acp-native-vocabulary.md` adds those native rows, `policy.allows('tts text')` resolves to the builtin `tts` row from subplan 13. So both subcommands follow the `tts` row's Enabled setting. Once 15 lands, each follows its own row with no change here. `completeTtsCommand` checks the policy itself, as `completeWebCommand` does, so a direct call honors it. `completeCommandLine` also refuses a disallowed prefix before any completer runs. The unit tests use a fake policy object, as `src/completion/web.test.ts` "completes only search when fetch is disabled" does. See [Assumption 7](#assumptions).
- Candidate matching is case-sensitive, like every other completion (`completeWord` with no `caseInsensitive`). Only the subcommand word is read case-insensitively.
- `src/completion/tts.ts` stays far under the 200-line limit, at about 45 code lines. `src/completion/index.ts` gains 2 code lines. Every import uses a `.js` relative specifier, and there are no re-exports.
- The `product/specs/tts.md` Completion section goes directly after Command grammar, as in `product/specs/web-search.md`, at the same heading level as the sections subplan 13 wrote. It is one paragraph in the style of the web-search one and links [[tab-completion]] for detail. The `product/specs/tab-completion.md` rule is a new section headed "TTS command (`tts text`, `tts file`)" at the `###` level, after the "Web command" section, with the same Context, Candidates, and Behavior bullets, stating requirements 1 to 7.

## Preserved behavior

1. `web` completion still offers its subcommands. Regression to prevent: the new `tts` completer claiming `web` lines, or the `completeUnusedFlag` export changing web flags. Test: `src/completion/web.test.ts` "completes the subcommands". (Source preserved behavior 6.)
2. `file read` paths still complete against the read root, not the shell directory. Regression to prevent: the `completePathArgument` export changing its contract, or `completeTtsCommand` landing ahead of `completeFileReadCommand`. Test: `src/completion/index.test.ts` "completes file read paths from the read root, not the shell directory".

## Assumptions

1. Root-relative path completion exists but is module-private, and offers nothing for an undefined root: `src/completion/file-read.ts:25` `function completePathArgument(cursor: CompletionCursor, root: string | undefined): CompletionResult {` returning `root === undefined ? unchanged(cursor) : completeFilePath(cursor, root)`.
2. The unused-flag helper is module-private, offers flags only for a `-` token at argument index 3 or later, and treats any flag in the words after the subcommand as used: `src/completion/web.ts:14` `function completeUnusedFlag(cursor: CompletionCursor, flags: string[]): CompletionResult {` with `cursor.token.startsWith('-') && cursor.argumentIndex >= 3` and `cursor.preceding.slice(2)`.
3. The cursor's `argumentIndex` is the number of whole words before the token, and `command` is the lowercased first word: `src/completion/cursor.ts:10` `return { before, after, tokenStart, token, preceding, command, argumentIndex: preceding.length };`, with `src/completion/cursor.ts:9` `.toLowerCase()`.
4. Web provider completion reads names from the default registry without activating a provider: `src/completion/web.ts:28` `completeWord(cursor, ['auto', ...webSearchProviderNames()])`, and `src/completion/web.test.ts` "does not activate a provider when completing provider names".
5. `completeCommandLine` chains the command completers with `??`, passes `fileReadRoot` to `completeFileReadCommand`, and falls back to `completeFilePath` only when every completer returns `null`: `src/completion/index.ts:97` `completeWebCommand(cursor, policy) ??`, `src/completion/index.ts:96` `completeFileReadCommand(cursor, fileReadRoot, policy) ??`, `src/completion/index.ts:101` `?? completeFilePath(cursor, cwd, { readDirectory });`.
6. The controller passes the local read root as `fileReadRoot`, which is `undefined` for a remote tab: `src/controller/completion.ts:60` `localReadRoot(managers, tab.label),`, and `src/file-read/tab-read.ts:10` `if (tab?.remote) return undefined;`.
7. A name with no settings row of its own resolves to its owning row, and is allowed when no row resolves: `src/native-commands/policy.ts:28` `if (!row) return undefined;`, with `src/native-commands/policy.ts:16` `effectiveEnabled: row?.effectiveEnabled ?? true,`. The top-level gate refuses a disallowed prefix first: `src/completion/index.ts:78` `if (!prefix.startsWith('!') && !policy.allows(prefix)) return unchanged(cursor);`.

## Existing functionality

1. The web completer, the model for `completeTtsCommand`: `src/completion/web.ts:48` `export function completeWebCommand(`.
2. The unused-flag helper, reused after export: `src/completion/web.ts:14` `completeUnusedFlag`.
3. Path completion against a root, reused after export: `src/completion/file-read.ts:25` `completePathArgument`.
4. Word completion and the empty result: `src/completion/helpers.ts:51` `export const completeWord = (`, `src/completion/candidates.ts:7` `export function unchanged(cursor: CompletionCursor): CompletionResult {`.
5. The completion policy default: `src/completion/command-policy.ts:37` `export const ALL_ENABLED_POLICY: CompletionPolicy = completionPolicy();`.
6. The chain test pattern with a read root and a real-row policy: `src/completion/index.test.ts` "completes file read paths from the read root, not the shell directory", and `policyWith` at `src/completion/index.test.ts:14`.

## Implementation steps

1. **Completer.** These changes land in one commit:
   - Add `export` to `completePathArgument` in `src/completion/file-read.ts` and to `completeUnusedFlag` in `src/completion/web.ts`.
   - Add `src/completion/tts.ts` and `src/completion/tts.test.ts`.
   - Chain the completer, and add its doc bullet, in `src/completion/index.ts`.
   - Add a `tts` describe block to `src/completion/index.test.ts`.
   - Add the Completion section to `product/specs/tts.md` and the `TTS command` rule to `product/specs/tab-completion.md`.

   Build: `$janissary/scripts/run.mjs check-diff`, which must pass on this commit.

Example completions:

```
tts <Tab>                                   → file  text
tts text Hello --<Tab>                      → --format --model --output --play --provider --voice-id --voice-name
tts text Hello --voice-id x --<Tab>         → --format --model --output --play --provider
tts text Hi --voice-name Brian Cox --<Tab>  → --format --model --output --play --provider
tts text Hello --format <Tab>               → mp3  wav
tts text Hello --provider <Tab>             → auto  elevenlabs
tts text Hello --play --<Tab>               → --format --model --output --provider --voice-id --voice-name
tts text --<Tab>                            → (nothing)
tts file no<Tab>                            → tts file notes/   (local tab)
tts text Hi --output cl<Tab>                → tts text Hi --output clips/   (local tab)
tts file no<Tab>                            → (nothing, remote tab)
```

## UI design

1. **Completion.** Candidates appear in the command bar's existing completion list, as for `web`. Nothing is offered for the text or for the `--model`, `--voice-id`, and `--voice-name` values. In a remote tab nothing is offered for paths, while subcommands, flags, and the `--provider` and `--format` values still complete. A disabled `tts text` or `tts file` row hides that subcommand and its arguments. A disabled `tts` row hides everything under `tts`. No new key bindings, focus changes, or components.

## Tests

- `src/completion/tts.test.ts` uses `at(line)` = `readCompletionCursor(line, line.length)` as in `src/completion/web.test.ts`, and a temporary root from `mkdtempSync` holding a `notes/` directory and a `notes.txt` file, removed in `afterAll`. Scenarios:
  - `tts ` gives `['file', 'text']`, and `tts t` becomes `tts text ` (requirement 1).
  - A fake policy `{ allows: (input) => input !== 'tts text', names: [] }` gives only `['file']`. Under it, `tts text Hi -` returns the line unchanged with no matches, and `tts file a.txt -` still gives the flags. The mirror case uses a policy that disallows `tts file` (requirements 1, 7).
  - `tts text Hello -` gives all seven flags sorted, and `tts file notes.txt -` gives the same (requirement 2).
  - `tts text -` gives nothing (requirement 2).
  - `tts text Hi --format wav -` drops `--format` (requirement 2).
  - `tts text Hi --play -` drops `--play`, and `tts text Hi --play x` gives nothing (requirement 2).
  - Neither voice flag is offered after `--voice-name George -`, after `--voice-name Brian Cox -`, or after `--voice-id abc -` (requirement 3).
  - `--provider ` gives `['auto', 'elevenlabs']`, and the test spies on each `ttsProviderCatalog` manifest's `activate` and asserts it is never called (requirement 4).
  - `--format ` gives `['mp3', 'wav']`, and `--format m` becomes `--format mp3 ` (requirement 4).
  - `tts file no` with the root gives `['notes', 'notes.txt']`, and `tts text Hi --output notes/` lists that directory (requirement 5).
  - The same two lines with an `undefined` root give no matches and an unchanged line (requirement 5).
  - These give no matches and an unchanged line: the text words (`tts text Hel`), `--model `, `--voice-id `, `--voice-name `, and `--voice-name Brian C` (requirement 6).
  - `TTS TEXT Hi -` gives the flags, because the subcommand is read case-insensitively (requirement 2).
  - `tts speak x` gives no matches (requirement 6).
  - `completeTtsCommand(at('web s'), root)` is `null` (preserved behavior 1).
- `src/completion/index.test.ts` gets a new `completeCommandLine — tts command` describe block. It uses the existing `dir` fixture, which holds `report.txt`, and `policyWith`:
  - `tts text rep` and `tts speak rep` give no matches and do not fall back to `report.txt` (requirement 6).
  - `tts file rea`, with a separate read root holding `readme.md` passed as `fileReadRoot`, becomes `tts file readme.md `. Without `fileReadRoot` it gives no matches (requirement 5).
  - `tts ` under `policyWith(['tts'])` gives nothing (requirement 7).
- `src/completion/web.test.ts` "completes the subcommands" keeps passing (preserved behavior 1), as does every other `web.test.ts` case.
- `src/completion/index.test.ts` "completes file read paths from the read root, not the shell directory" keeps passing (preserved behavior 2).
- The two spec edits (requirement 8) are checked by reading, below.

## Out of scope

- The native `tts text` and `tts file` settings rows that give each subcommand its own toggle (`tts-command-elevenlabs-15-acp-native-vocabulary.md`). Until then both follow the `tts` row.
- Completing `--model`, `--voice-id`, or `--voice-name` values from a provider's catalog, which would need network I/O during completion.
- Completing paths in a remote tab.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes.
2. Start Janissary in a scratch project with a `notes/` directory and work in a local shell tab:
   - Type `tts ` and press Tab: expect `file` and `text`.
   - Type `tts file no` and press Tab: expect `notes/`.
   - Type `tts text Hi --voice-name George --` and press Tab: expect `--format`, `--model`, `--output`, `--play`, and `--provider`, with no voice flag.
   - Type `tts text Hi --format ` and press Tab: expect `mp3` and `wav`.
   - Type `tts text rep` and press Tab: expect nothing, and no filesystem names.
3. In a remote tab, type `tts file ` and press Tab: expect no paths. `tts text Hi --` and Tab still lists the flags.
4. Any of these is a failure: a path list in the remote tab, a voice flag offered after `--voice-name`, or filesystem names for a text word.
5. Read `product/specs/tts.md` and confirm its Completion section follows Command grammar and links [[tab-completion]]. Read `product/specs/tab-completion.md` and confirm the `TTS command` rule follows `Web command` and states requirements 1 to 7. A missing rule, or one that disagrees with the examples above, is incomplete.
