# State in the serve help page and spec that `serve` lines reach the application and `!serve` reaches a program named serve

**Complexity: 1/10** — help and spec edit only: 0 production lines or files, 5 requirements, no test scenarios (p=2.84)

## Goal

The serve plugin registers `serve` as an application command, so in a shell tab's command bar any line whose first word is `serve` is answered by Janissary rather than zsh. A line that is not a valid `serve web` line, such as `serve -s build` for the widely installed npm `serve` program, answers `Usage: serve web [<path>] [--port <number>]` instead of running the program. Neither `help/serve.md` nor `product/specs/serve-web.md` says so, and neither names the `!` prefix that sends the line to zsh. This plan states both, leaving the behavior, which requirement 31 of the feature plan chose deliberately, unchanged.

## Requirements

1. `help/serve.md` has a **Notes** bullet saying that in a shell tab's command bar any line starting with `serve` runs this command. From the backlog entry: "Add a Notes bullet to `help/serve.md` saying that in a shell tab's command bar any line starting with `serve` runs this command".
2. The same bullet says a program of the same name, such as the npm `serve` package, is run with a leading `!` (`!serve -s build`) or typed in the terminal itself. From the backlog entry: "so a program of the same name, such as the npm `serve` package, is run with a leading `!` (`!serve -s build`) or typed in the terminal itself."
3. The bullet points at the general `!` prefix row in `help/keys.md` rather than restating it. From the backlog entry: "point at the general `!` prefix row in `help/keys.md` rather than restating it."
4. `product/specs/serve-web.md` § Command gains one sentence stating the same: a command-bar line starting with `serve` reaches this command, and a program named `serve` is run with a leading `!` or from the terminal. From the backlog entry: "Add the same statement as one sentence to `product/specs/serve-web.md` § Command."
5. Both additions are user-facing and name no code identifiers. From the backlog entry: "Keep both user-facing, with no code identifiers".

## Design decisions

- Add the help statement as a new bullet directly after the first **Notes** bullet ("Run it from a shell tab. …"), since both describe how the command is reached from a shell tab.
- Refer to the keys page by name ("the `!` prefix under shell tab controls in `help keys`") the way help pages refer to one another in prose, without repeating what the prefix does beyond the serve case.
- Put the spec sentence at the end of § Command, after the paragraph on accepted commands, so the existing bullets on `<path>` and `--port` stay together.
- Change no code: the proposal states that requirement 31 of `product/plans/complete/add-the-serve-web-path-command.md` requires the usage line for a non-`web` subcommand (see Assumption 2).

## Preserved behavior

1. A shell command-bar line with a leading `!` is routed to zsh, even when it names an application command; a regression would send `!serve -s build` to the serve command. Pinned by `shell command line rules › offers a line to the application unless it opens with the shell marker` in `web/src/plugins/shell/command-line-rules.test.ts`.
2. A leading `!` resolves through the shell command registry entry; a regression would resolve `!serve` to the serve command. Pinned by `resolveCommand › resolves a leading \`!\` through the shell command registry entry` in `src/commands/resolve.test.ts`.

## Assumptions

1. The serve plugin registers `serve` as an application command: `src/plugins/serve/manifest.ts:16` `command: 'serve'`.
2. Any line after `serve` whose first word is not `web` answers the usage line: `src/plugins/serve/parse-argument.ts:26` `if (tokens?.[0]?.toLowerCase() !== 'web') return { error: SERVE_USAGE };`.
3. The keys help already documents the general prefix: `help/keys.md:53` "| `!` prefix | Send the line straight to zsh, even when it names an application command |".
4. No test pins the wording of `help/serve.md` or the spec; `src/commands.test.ts` checks only that each command has a help page.

## Existing functionality

1. The `!` prefix row under **Shell tab controls** in `help/keys.md:53` — referenced, not restated.
2. The spec's § Refusals already lists "a subcommand other than `web`" under the usage line in `product/specs/serve-web.md`; the new sentence in § Command explains what that means for a program named `serve`.

## Implementation steps

1. Add the **Notes** bullet to `help/serve.md` after the "Run it from a shell tab." bullet. Build command: `$janissary/scripts/run.mjs check-diff`. It reads roughly: "In a shell tab's command bar, any line that starts with `serve` runs this command, so `serve -s build` answers the usage line. To run another program named `serve`, such as the npm `serve` package, start the line with `!` (`!serve -s build`; see the `!` prefix under shell tab controls in `help keys`) or type it in the terminal itself."
2. Add the sentence to the end of `product/specs/serve-web.md` § Command. Build command: `$janissary/scripts/run.mjs check-diff`. It reads roughly: "In a shell tab's command bar any line whose first word is `serve` reaches this command, so a program named `serve`, such as the npm `serve` package, is run by starting the line with `!` (`!serve -s build`) or by typing it in the terminal."

## Tests

Documentation-only plan with no code changes. No tests are added; verify by reading `help/serve.md` and `product/specs/serve-web.md`. Preserved behavior entries 1 and 2 keep passing unchanged.

## Out of scope

- Any change to how `serve` lines are routed or parsed, or to the usage line.
- `documentation/user-documentation/` and `documentation/developer-documentation/`, owned by `update-documentation.md`.
- `help/keys.md`, which already documents the `!` prefix.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the new **Notes** bullet in `help/serve.md` and the last sentence of `product/specs/serve-web.md` § Command and confirm both say a command-bar line starting with `serve` reaches this command and that `!serve` (or the terminal) runs a program named `serve`, and that the help points at the `!` prefix in `help keys`. The edit is incomplete if either file omits the `!` escape or names a code identifier.
