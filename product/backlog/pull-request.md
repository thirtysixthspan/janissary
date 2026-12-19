<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* State in the serve help page and spec that a line typed in a shell tab's command bar that starts with `serve` now reaches the application, and that a program named `serve` is run with `!serve`.

Existing Issue: The serve plugin's `serve` command claim answers any shell command-bar line whose first word is `serve` with `Usage: serve web [<path>] [--port <number>]` unless it is a valid `serve web` line, so `serve -s build` for the widely installed npm `serve` program no longer reaches zsh. Neither `help/serve.md` nor `product/specs/serve-web.md` says so or names the `!` escape. Severity: 3/10

Existing Risk: 3/10 - A user who runs a `serve` program from a shell tab's command bar gets a usage line for a command they did not mean, and the serve help page, the one they would open to understand it, does not tell them how to reach their program.

Proposal Risk: 1/10 - The behavior is unchanged and now stated. The remaining cost is that the user still has to type the prefix, which requirement 31 of the feature plan chose deliberately.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2659 "tell serve users that serve lines in a shell command bar reach the application and that !serve reaches a program named serve". Add a Notes bullet to `help/serve.md` saying that in a shell tab's command bar any line starting with `serve` runs this command, so a program of the same name, such as the npm `serve` package, is run with a leading `!` (`!serve -s build`) or typed in the terminal itself. Add the same statement as one sentence to `product/specs/serve-web.md` § Command. Keep both user-facing, with no code identifiers, and point at the general `!` prefix row in `help/keys.md` rather than restating it. Do not change `parseServeArgument` in `src/plugins/serve/parse-argument.ts` or the command claim: the feature plan's requirement 31 requires the usage line for a non-`web` subcommand. The routing is pinned by ``resolves a leading `!` through the shell command registry entry`` in `src/commands/resolve.test.ts` and `offers a line to the application unless it opens with the shell marker` in `web/src/plugins/shell/command-line-rules.test.ts`, which must keep passing unchanged. `src/commands.test.ts` checks only that each command has a help page, so no test pins this wording; verify it by reading.
