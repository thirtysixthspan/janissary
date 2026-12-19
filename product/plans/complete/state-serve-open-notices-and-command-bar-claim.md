# State the serve tab's open notices and command-bar claim in the pull request description

**Complexity: 1/10** — no production lines or files, 4 requirements, description-only (p=2.71)

## Goal

The description of pull request #2659 describes the server tab's **Open in page tab** and **Open in browser** buttons only as running `open page|external <url>` through `dispatchLineWithOutput`. It never says that the `open` command's note, a string result, or `Could not open <url>.` is now posted to the notifications feed linked to the server tab. It also never says that in a shell tab's command bar any line whose first word is `serve`, such as the npm `serve -s build`, now reaches this command and answers the usage line unless it starts with `!`. Both behaviors are already in `product/specs/serve-web.md`, `help/serve.md` and the code. A reviewer approving from the description would miss them, and a later change could remove or contradict either as unspecified. Stating both, with anchors, brings the description level with the branch.

## Requirements

1. The Architecture paragraph's sentence about the page and browser buttons goes on to say that a note or string result from the `open` command is posted to the notifications feed linked to the server tab, that `Could not open <url>.` is posted when the command was not dispatched, and that a silent success posts nothing, anchored to `openUrl` and `openMessage` in `src/plugins/serve/intents.ts` and the four `serve intents` tests, from the proposal "extend the sentence about the page and browser buttons".
2. The `Proved by:` lines of How to verify steps 3 and 4 name the same four tests and say that a page tab or browser that opens shows no notice, from the proposal "Add the same anchors to the `Proved by:` lines of How to verify steps 3 and 4, and say there that a page tab or browser opening shows no notice".
3. The What section says that in a shell tab's command bar any line whose first word is `serve` reaches this command, so `serve -s build` answers `Usage: serve web [<path>] [--port <number>]`, while `!serve -s build` or the same line typed in the terminal reaches the program, from the proposal "add one sentence to the What section".
4. An Edge-cases How to verify step beside step 15 shows the same claim, anchored to `parseServeArgument` and `SERVE_USAGE`, the `docs` row of `parseServeArgument › answers the usage line for %j`, ``resolves a leading `!` through the shell command registry entry``, and the notes in `help/serve.md` and `product/specs/serve-web.md` § Command, and says that zsh running the real `serve` program is shown only by a manual run, from the proposal "one Edge-cases How to verify step beside step 15".

## Design decisions

- Edit only the pull request body, after the branch is pushed; no code, test, spec or help file changes, because the code, spec and help already state both behaviors (Assumptions 1–5).
- Insert the new Edge-cases step as step 16, directly after step 15 (the `!` prefix step it extends), and renumber the old steps 16 and 17 to 17 and 18. No other paragraph refers to those two step numbers (Assumption 6).
- Leave every other paragraph byte-for-byte as written, and state no commit SHAs or change-set counts, as Step 8 of the task requires.

## Preserved behavior

1. The page and browser buttons still dispatch `open page|external <url>`; the description must not imply they stopped doing so. Pinned by `serve intents › runs the open command for the page tab and the system browser` in `src/plugins/serve/activate.test.ts`.
2. A `!`-prefixed command-bar line still reaches zsh. Pinned by ``resolves a leading `!` through the shell command registry entry`` in `src/commands/resolve.test.ts`.

## Assumptions

1. The open outcome is posted through `notifyUser`: `src/plugins/serve/intents.ts:19` `function openMessage(url: string, result: DispatchResult)`, `:22` `` `Could not open ${url}.` ``, and `:37` `capabilities.notifyUser(message, { tab: payload.instanceKey })` inside `openUrl`.
2. The four tests exist under `serve intents` in `src/plugins/serve/activate.test.ts`: `posts the open command's note to the notifications feed, linked to the server tab`, `posts a string result in place of the output` (`:287`), `posts a could-not-open line when the open command was not dispatched` (`:293`), `posts nothing for an open command that succeeded silently` (`:299`).
3. A first token other than `web` answers the usage line: `src/plugins/serve/parse-argument.ts:26` `if (tokens?.[0]?.toLowerCase() !== 'web') return { error: SERVE_USAGE };`, with `SERVE_USAGE` at `:3`, and the `docs` row at `src/plugins/serve/parse-argument.test.ts:25` of `answers the usage line for %j` (`:35`).
4. `src/commands/resolve.test.ts:13` `it('resolves a leading `!` through the shell command registry entry'`.
5. The behaviors are specified: `help/serve.md:24` "any line that starts with `serve` runs this command, so `serve -s build` answers the usage line", `product/specs/serve-web.md:15` "any line whose first word is `serve` reaches this command", and `product/specs/serve-web.md:63` "is posted to the notifications feed".
6. The current body refers to steps 1, 8 and 9 by number ("as in step 9", "as in step 8", "in step 1") and never to steps 16 or 17.

## Existing functionality

1. `gh pr edit --body-file` with a body file under `./temp/`, as Step 8 of `ai/tasks/feature/work-pull-request-issue.md` prescribes.

## Implementation steps

1. After the branch is pushed, read the current body with `gh pr view <url> --json body`. In the What section's first paragraph, add the command-bar sentence after the sentence describing `--port <number>`. Extend the Architecture paragraph's last sentence about the page and browser buttons with the notification outcomes and their anchors. Append the four tests and the no-notice note to the `Proved by:` lines of steps 3 and 4. Insert the new Edge-cases step 16 after step 15 and renumber the old 16 and 17. Write the full body to `./temp/pr-body.md`, diff it against the original, and apply it with `gh pr edit --body-file`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

Documentation-only: no code changes and no new tests. Verify by reading the updated pull request body.

## Out of scope

- Any code, test, spec or help change.
- Every paragraph of the description other than the What section's first paragraph, the Architecture paragraph, How to verify steps 3, 4 and the Edge-cases numbering after step 15.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the pull request body with `gh pr view <url> --json body` and confirm that the Architecture paragraph names `openUrl`, `openMessage` and `Could not open <url>.`, that steps 3 and 4 name the four `serve intents` tests, that the What section and a new step 16 state that `serve -s build` answers the usage line while `!serve -s build` reaches the program, and that a diff against the previous body changes nothing else. The edit is incomplete if any named test or symbol is missing from the branch or any other paragraph differs.
