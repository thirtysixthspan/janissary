# Anchor the tts pull request description's examples, captions, and verification expectations to code and tests

**Complexity: 2/10** — 0 added production lines, 0 production files, 5 requirements, 5 scenarios (p=3.502)

## Goal

Pull request #2674's What section already ties each claim to a `path:line`, but its Behavior examples, Screenshots captions, and How to verify Expect lines name no code or test. A reviewer has to take those user-visible lines on trust, and a later change to one of them leaves the description stale with nothing pointing at what moved. Giving each claim the code and test that produce it lets a reviewer check the description against the branch from the description alone.

## Requirements

1. Each line of the Behavior examples transcript is followed by the code path that produces it and a test that pins it: the `Wrote …` line, the `--output` extension refusal, the `Protected file` refusal, `TTS: no provider configured.`, and the remote `--play` refusal ("anchor the description's behavior examples … to code or tests").
2. The agent fenced-block example and the MCP call example each name the matcher or schema that accepts them and the test that pins it.
3. Each of the four Screenshots images is followed by the source of what it shows: the usage and refusal lines, `help/tts.md`, the command rows from `COMMAND_FORMS` and `NATIVE_ACP_COMMANDS`, and the `tell` role's grants from `DEFAULT_ROLES` ("For each screenshot caption, name the command row source").
4. Each How to verify step with an Expect line names the code or test behind that expectation; step 1, which only runs the diff check, stays unchanged.
5. The claims themselves, the image alt text, the title, and every other section of the description stay byte-for-byte as authored, and the added text cites paths, symbols, and lines rather than counts or commit SHAs ("Cite paths and symbols, not counts or commit SHAs, and leave the claims themselves unchanged").

## Design decisions

- Use the description's existing anchor style, a backticked `path:line` in parentheses, so the new anchors read like the What section's.
- Keep the Behavior examples transcript block unchanged and put the anchors in a list right after it, one bullet per example line, because a comment inside the block would read as command output.
- Leave each image's alt text as written and add one `Source:` line under each image, because alt text renders no code spans or links.
- Point the transcript caption's claim that the web drops text from the first `<text>` placeholder at `literalUsage` in `web/src/shared/transcript/markdown.ts`, which escapes placeholders only when every line after the `Usage:` line is indented, so the second unindented `Usage:` line in `TTS_USAGE` reaches the sanitizer as written.
- Where a test pins a claim with a different literal path, name the test as it stands rather than claiming an exact match: the `Protected file` test uses `.janissary/tts/a.wav`, not `.janissary/hi.wav`.
- Apply the corrected body with `gh pr edit --body-file` only after the push, per Step 8 of `ai/tasks/feature/work-pull-request-issue.md`.

## Preserved behavior

1. The `Wrote <path> (<seconds> s).` line the description quotes must not change as a side effect of this fix, pinned by `writes the default file named from now and answers the Wrote line` in `src/tts/run.test.ts`.
2. The `--output` extension and protected-path refusals must keep running before any provider call, pinned by `refuses %s before any provider call` in `src/tts/run.test.ts`.

## Assumptions

1. The `Wrote` line is built at `src/tts/run.ts:106` (`` text: `Wrote ${written.path} (${seconds} s).` ``).
2. The extension refusal comes from `src/tts/output-path.ts:23` (`export function ttsOutputRefusal`), and the protected-path refusal from `src/tts/output-path.ts:30` (`export function resolveTtsOutput`).
3. `TTS: no provider configured.` comes from `src/tts/providers/resolution.ts:39` (`if (configured.length === 0) return lineResult('TTS: no provider configured.');`).
4. The remote `--play` refusal is `src/tts/tab-tts.ts:11` (`const REMOTE_PLAY_REFUSAL`).
5. The agent reply-line matcher is `src/tts/command.ts:151` (`export function isTtsReplyLine`), wired into the `tts` tool entry at `src/acp/tool-table.ts:106` (`owner: 'tts'`).
6. The MCP worked call is `src/mcp/tts-tool.ts:13` (`'text example: {"action":"text"`), and the arguments become a command in `src/mcp/tts-tool.ts:89` (`export function validateTtsArgs`).
7. The parent `tts` row is `src/commands/forms.ts:39` (`tts: { name: 'tts', forms: ['tts'] }`), the native rows come from `src/plugins/roles/shared.ts:29` (`'tts text'`), and the Agent access control renders only for a row with a native tool at `web/src/plugins/commands/CommandRow.tsx:49` (`row.nativeTool !== undefined`).
8. The `tell` role's grants are `src/plugins/roles/default-roles.ts:66` (`'web search', 'web fetch', 'tts text', 'tts file'`).
9. Usage placeholders are kept literal only when later lines are indented, at `web/src/shared/transcript/markdown.ts:11` (`if (lines.slice(usageAt + 1).some((line) => line !== '' && !/^[ \t]/.test(line))) return text;`).

## Existing functionality

1. The What section of the description, which already anchors each claim as `` (`path:line`) ``, is the style the new anchors copy.
2. The body-file workflow in `ai/tasks/feature/work-pull-request-issue.md` Step 8.5 (`gh pr edit <reference> --body-file ./temp/pr-body.md`) is reused unchanged to apply the correction.

## Implementation steps

1. Read the current body with `gh pr view 2674 --json body` and confirm each anchor named under Assumptions against the branch head. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Write the revised body to `./temp/pr-body.md`: add the anchor list under the Behavior examples transcript, the anchors after the agent and MCP examples, one `Source:` line under each image, and the anchors after each How to verify Expect line, leaving every other byte as authored. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Promote this plan, remove the resolved entry from `product/backlog/pull-request.md`, commit and push, then apply the body with `gh pr edit 2674 --body-file ./temp/pr-body.md` and confirm it with `gh pr view 2674 --json body`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

This is a description-only fix with no code changes, so it adds no automated tests; it is verified by reading the revised description against the code. The tests named under Preserved behavior must keep passing unchanged.

## Out of scope

- Any change to the tts code, tests, specs, or help.
- The description's title, What section, Known limitations, and Plan line.
- Changing the claims themselves, including the screenshot alt text.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the applied body from `gh pr view 2674 --json body`: every Behavior examples line, both agent and MCP examples, all four images, and How to verify steps 2 through 7 carry a `path:line` anchor, and each anchor opens on the symbol or test it names at the pushed head. The edit is incomplete if any of those claims has no anchor, if an anchor lands on an unrelated line, or if a diff against the original body shows a change outside those three sections.
