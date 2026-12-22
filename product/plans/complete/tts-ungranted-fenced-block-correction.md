# Say an ungranted role's fenced tts block draws the shared correction

**Complexity: 1/10** — documentation and test only: 0 production lines, 0 files, 6 requirements, 2 scenarios (p=3.36)

## Goal

The Agent tool sections of `product/specs/tts.md` and `help/tts.md` say a `tts` line stays prose when the role grants neither tts command. The TTS tool section of `product/specs/acp.md` and the tool extractor both say otherwise for a fenced block: a `tts` command inside the labelled block from such a role is not a recognized command and draws the shared correction, which consumes a step instead of ending the turn. The run-prompt test named for the prose rule feeds only a bare unfenced line, which is prose whatever the role grants, so it would not notice a regression in grant-based extraction. This repair makes the three documents state one rule and makes the test exercise the fenced case, as the pull request backlog entry asks: "Correct the TTS spec and help tts page's claim that an ungranted role's tts line stays prose, which the ACP spec and the extractor contradict for a fenced block, and make the matching prompt test pin the grant it names." Extraction behavior does not change.

## Requirements

1. The `### Agent tool` section of `product/specs/tts.md` says a role granting neither subcommand gets no TTS tool, so a `tts` command inside the labelled block is not a recognized command and draws the shared correction ("a `tts` command inside the labelled block is not a recognized command and draws the shared correction").
2. The same section says a bare `tts` line outside the block is prose that ends the turn whatever the role grants ("a bare `tts` line outside the block is prose that ends the turn whatever the grants").
3. The `**Agent tool**` section of `help/tts.md` no longer implies an ungranted role's fenced `tts` block is prose, and states that it draws the shared correction ("whose sentence 'and so does a `tts` line when the role grants neither command' currently implies the fenced case is prose").
4. The same help section says a bare `tts` line outside the block is prose that ends the turn.
5. The run-prompt test for an ungranted role passes a fenced janissary block holding `tts text hi` to `deps.extractCommand` for a role granting only `file read` and expects `{ kind: 'mistake', commands: 1 }` ("expects `{ kind: 'mistake', commands: 1 }`").
6. That test keeps a separate assertion that a bare `tts text hi` line returns `{ kind: 'absent' }`, and its name describes both inputs ("so the test name and its inputs agree").

## Design decisions

- Leave `product/specs/acp.md` unchanged: its TTS tool section already matches `toolExtractor` (see [Assumption 1](#assumptions) and [Assumption 2](#assumptions)).
- Reword only the one sentence in each of `product/specs/tts.md` and `help/tts.md`; the help page keeps its `TTS …` prose sentence and its section order, which `src/commands.test.ts` pins (see [Assumption 4](#assumptions)).
- Reuse the file's existing `block` helper for the fenced input rather than writing the fence inline (see [Existing functionality 1](#existing-functionality)).
- Rename the test to "draws the shared correction for a tts block when the role grants neither tts command and leaves a bare line as prose", so its name covers both assertions.
- Leave the similar web sentences in `product/specs/web-search.md`, `product/specs/web-fetch.md`, and `product/specs/acp.md`'s web search section alone; they predate this pull request.

## Preserved behavior

1. `toolExtractor` returns `{ kind: 'mistake', commands: 1 }` for an ungranted fenced `tts text hi` and a batch for a granted one; the regression is an ungranted block being treated as prose or run. Pinned by "extracts a tts block only when a tts command is granted" in `src/acp/tool-table.test.ts`.
2. `help/tts.md` keeps its `**Agent tool**` section before `**Examples**` and still quotes the `--play` refusal; the regression is a reordered or missing section. Pinned by the tts help test in `src/commands.test.ts`.
3. A granted tts line runs through the tab service as an agent with the prompt signal; the regression is a changed route. Pinned by "runs a tts line through the tab service as an agent with the prompt signal" in `src/acp/run-prompt.test.ts`.

## Assumptions

1. The extractor marks any batch with an unowned command as a mistake: `src/acp/tool-table.ts:225` `return owned ? result : { kind: 'mistake', commands: 1 };`.
2. The ACP spec already states the rule: `product/specs/acp.md:302` "so a `tts` block in its reply is not a recognized command and draws the shared correction".
3. The current run-prompt test feeds only a bare line: `src/acp/run-prompt.test.ts:1644` `expect(deps.extractCommand('tts text hi')).toEqual({ kind: 'absent' });`.
4. `src/commands.test.ts:203` `expect(text.indexOf('**Agent tool**')).toBeLessThan(text.indexOf('**Examples**'));` pins the help section order.

## Existing functionality

1. The fenced-block helper in the run-prompt test: `src/acp/run-prompt.test.ts:266` `const block = (command: string): string => '```janissary\n' + command + '\n```';`.
2. The help page for web search already words the bare-line rule: `help/web.md:60` "A bare `web search` final line outside the block is prose that ends the turn, not a command", which the tts help wording follows.

## Implementation steps

1. In `product/specs/tts.md`, replace "A role granting neither subcommand receives no TTS tool, so a `tts` line stays prose." with a sentence saying such a role receives no TTS tool, so a `tts` command inside the block is not a recognized command and draws the shared correction instead of ending the turn, followed by one saying a bare `tts` line outside the block is prose that ends the turn whatever the role grants. Run `$janissary/scripts/run.mjs check-diff`.
2. In `help/tts.md`, end the `TTS …` prose sentence after "stays prose", then add that a bare `tts` line outside the block is prose that ends the turn, and that when the role grants neither command a `tts` block draws the shared correction instead of running. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/acp/run-prompt.test.ts`, rename the ungranted-role test and add the fenced assertion described under Tests, keeping the bare-line assertion and the `runTtsInTab` not-called check. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/acp/run-prompt.test.ts`, describe 'runCorePrompt tts routing', the renamed ungranted-role test:
  - Requirement 5: for role `ask` granting only `file read`, `deps.extractCommand(block('tts text hi'))` equals `{ kind: 'mistake', commands: 1 }`.
  - Requirement 6: `deps.extractCommand('tts text hi')` equals `{ kind: 'absent' }`, and `runTtsInTab` is not called.
- Requirements 1 to 4 are documentation changes, verified by reading the documents.

## Out of scope

- Extraction behavior in `src/acp/tool-table.ts`.
- `product/specs/acp.md`, which already matches the code.
- The pre-existing web sentences in `product/specs/web-search.md` and `product/specs/web-fetch.md`.
- MCP tool sections, which later subplans add.
- `documentation/user-documentation/` and `documentation/developer-documentation/`.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and confirm lint, typecheck, and the related tests pass. Then run `npx vitest run src/acp/run-prompt.test.ts src/acp/tool-table.test.ts src/commands.test.ts` and confirm every test passes; the renamed test fails if the fenced block is ever extracted as absent. Read the Agent tool sections of `product/specs/tts.md` and `help/tts.md` beside the TTS tool section of `product/specs/acp.md` and confirm all three say a fenced `tts` block from an ungranted role draws the shared correction and a bare line is prose; any remaining "a `tts` line stays prose" for an ungranted role shows the edit is incomplete.
