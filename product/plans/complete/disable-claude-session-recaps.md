# Disable Claude Code session recaps in project settings
**Complexity: 1/10** — Three added lines in one configuration file cover both init cases (p=3.356).

## Goal

Turn off the recap that Claude Code shows when someone returns to a session. Use the project configuration that Janissary ships and installs.

## Requirements

1. For “disable claude code session recaps via configuration,” a fresh `janus init` must install Claude Code settings that disable session recaps.
2. For “disable claude code session recaps via configuration,” running `janus init` again must disable recaps even if the previous project settings enabled them.

## Design decisions

- Set `CLAUDE_CODE_ENABLE_AWAY_SUMMARY` to the string `"0"` in the project environment. Claude Code gives this [documented override](https://code.claude.com/docs/en/env-vars) precedence over the session recap toggle.
- Use the existing configuration copy on both runs, as described in [Assumptions](#assumptions).

## Preserved behavior

1. An init refresh must preserve custom files alongside the standard configuration. The test “refreshes standard configuration while preserving custom files” guards against deleting custom rules.

## Assumptions

1. The shipped project settings are the source for every run. `src/project/init.ts:100` loops over `CONFIG_DIRS` and `src/project/init.ts:54` uses `copyFileSync` for each file.

## Existing functionality

1. Reuse `scaffoldProject` in `src/project/init.ts:83` to exercise the installed settings in a scratch directory.
2. Keep the existing `attribution` and `permissions` entries in `.claude/settings.json:2` and `.claude/settings.json:5`.

## Implementation steps

1. Add the recap override to the `env` object in `.claude/settings.json` and run `$janissary/scripts/run.mjs check-diff`. The installed JSON should contain the string `"0"` under the documented variable.
2. Add the two cases in `src/project/init.test.ts` and run `$janissary/scripts/run.mjs check-diff`.
3. Update the standard Claude configuration descriptions in `product/specs/cli.md` and `documentation/user-documentation/workflows/creating-a-new-project.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Claude Code omits the automatic recap above the prompt when a user returns to an idle session in the project. The existing init output and prompts require no changes.

## Tests

In `src/project/init.test.ts`, parse the installed JSON and check the literal string `"0"` for a new project (requirement 1) and a project with a prior value of `"1"` (requirement 2). The old template leaves the variable absent in both cases.

## Out of scope

Global Claude Code preferences and harness launch flags.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Run `node bin/janus.mjs init temp/recap-check` in an empty scratch directory and inspect the installed Claude settings. Run the same command again after setting the variable to `"1"`. Both runs must produce `"0"`. A missing key, a number or a retained `"1"` fails the check.
