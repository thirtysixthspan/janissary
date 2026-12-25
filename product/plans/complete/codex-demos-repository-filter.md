# Pass JANISSARY_DEMOS_REPOSITORY to Codex shell commands

**Complexity: 1/10** — One configuration line covers two requirements and three verification scenarios (p=3.31)

## Goal

Let a Codex harness's shell commands receive `JANISSARY_DEMOS_REPOSITORY` when a valid `demos.repository` setting is loaded, so demo tooling run from Codex targets the configured repository instead of deriving a default or stopping.

## Requirements

1. The standard Codex configuration's shell-environment include filters name `JANISSARY_DEMOS_REPOSITORY`, so commands Codex runs receive the variable the harness process was spawned with when a valid demos setting is loaded.
2. `scaffoldProject` carries that entry into both a new project's `.codex/config.toml` and an existing project's refreshed configuration, for the same reason every other preserved spawn variable is carried there.

## Design decisions

- Add one `JANISSARY_DEMOS_REPOSITORY = "include"` line to `.codex/config.toml` under `[shell_environment_policy.filters]`, beside the other `JANISSARY_*` entries and before the lowercase `janissary` entry. No other filter, setting, or policy line changes.
- Change nothing in `withJanissaryHome`: requirement 4 of the demos-setting subplan already sets the variable from a valid setting and deletes it when absent or invalid on every non-browser spawn, so an include filter only preserves a variable that is present and never creates one.
- Extend the variable list in the existing `src/project/init.test.ts` filter case rather than adding a separate test, following the precedent of earlier Codex filter additions: that case already runs for both a new project and an existing configuration and asserts each preserved variable's exact filter line.
- Update the Codex-filter paragraph in `product/specs/workspaced-agent.md`, which enumerates the include filters, to name `JANISSARY_DEMOS_REPOSITORY` among them. The sandbox spec's paragraph on the variable already states the set-or-delete contract and needs no change.

## Preserved behavior

1. `withJanissaryHome` keeps setting the variable from a valid setting, overriding a stale inherited value, and deleting it when no valid setting is loaded, without mutating its input. The regression to prevent: the Codex fix creates the variable, or lets a stale value through when no setting is loaded. Pinned by `src/sandbox/environment.test.ts:154` `sets JANISSARY_DEMOS_REPOSITORY from a valid demos setting, keeping unrelated entries and PATH`, `lets a valid demos setting override a stale inherited JANISSARY_DEMOS_REPOSITORY` at line 165, and `removes an inherited JANISSARY_DEMOS_REPOSITORY when no valid setting is loaded, without mutating the input` at line 172, all of which must keep passing unchanged.
2. The dedicated browser child still receives no `JANISSARY_DEMOS_REPOSITORY`. The regression to prevent: the variable is added to the browser allowlist while extending the Codex filter. Pinned by `src/sandbox/browser/spawn.test.ts:159` `gives a browser no JANISSARY_DEMOS_REPOSITORY even with a valid setting and an ambient value`, which must keep passing unchanged.
3. Every other preserved Codex filter variable stays in the installed configuration. The regression to prevent: adding the line drops or renames a neighbouring entry. Pinned by the same `src/project/init.test.ts` filter case at line 59, `includes spawn paths, the zsh temp prefix, shared memory, and tab labels in %s Codex shell configuration`, whose existing variables must keep passing.

## Assumptions

1. A Codex harness process already receives the variable when a valid setting is loaded: `src/sandbox/environment.ts:151` `const repository = getConfig().demos?.repository` with `else result.JANISSARY_DEMOS_REPOSITORY = repository` at line 153 in `withJanissaryHome`, which every non-browser spawn passes through.
2. Codex drops variables its shell-environment filters do not include, and the shipped configuration's own comment describes its include filters as an allowlist: `.codex/config.toml:4` "Include filters form an allowlist" under `[shell_environment_policy.filters]` at line 12.
3. `scaffoldProject` copies the shipped `.codex/` directory verbatim into a project, new or existing: `src/project/init.ts:22` `const CONFIG_DIRS = ['.codex', '.claude']`, installed at line 77, so one shipped line reaches every refreshed project with no code change in `init.ts`.

## Existing functionality

1. `[shell_environment_policy.filters]` at `.codex/config.toml:12` defines the Codex shell allowlist, with the `JANISSARY_*` entries at lines 25–32 (`JANISSARY_BROWSER_WS_ENDPOINT`, `JANISSARY_MEMORY`, `JANISSARY_PLAYWRIGHT`, `JANISSARY_NODE`, `JANISSARY_TAB`, `JANISSARY_HARNESS`, `JANISSARY_MODEL`, `JANISSARY_EFFORT`) beside `janissary`, `root` and `workspace` at lines 33–35; the new entry joins that group.
2. The filter case at `src/project/init.test.ts:59` runs `scaffoldProject` for both a new project and an existing configuration and asserts each variable's exact `<name> = "include"` line at line 75; the verbatim-copy case at line 43 (`installs the standard Codex and Claude configurations`) already pins that the scaffolded file equals the shipped `.codex/config.toml`.
3. The Codex-filter paragraph at `product/specs/workspaced-agent.md:131` enumerates the include filters (`GH_TOKEN`, `GITHUB_TOKEN`, `PATH`, `HOME`, and the rest) and is the spec text the new entry extends; the set-or-delete contract it relies on is stated at `product/specs/sandbox.md:321`.

## Implementation steps

1. Add `JANISSARY_DEMOS_REPOSITORY = "include"` to `.codex/config.toml` under `[shell_environment_policy.filters]`, after `JANISSARY_EFFORT` and before `janissary`. Run `$janissary/scripts/run.mjs check-diff`.
2. Add `JANISSARY_DEMOS_REPOSITORY` to the preserved-variable list in the `src/project/init.test.ts` filter case at line 74, so both the new-project and existing-configuration runs assert its exact filter line. Run `$janissary/scripts/run.mjs check-diff`.
3. Add `JANISSARY_DEMOS_REPOSITORY` to the include-filter list in the Codex paragraph at `product/specs/workspaced-agent.md:131`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A shell command run by Codex in a trusted project with the standard configuration and a valid `demos.repository` setting can read the configured repository through `JANISSARY_DEMOS_REPOSITORY`; with no valid setting it reads nothing, exactly as in other harnesses.

## Tests

- `src/project/init.test.ts`, in the filter case at line 59: both the new-project and existing-configuration runs assert the exact line `JANISSARY_DEMOS_REPOSITORY = "include"` among the preserved variables (requirements 1 and 2). This fails without the `.codex/config.toml` line, because the scaffolded configuration is copied verbatim from the shipped file and the assertion names the variable literally.
- No new test for the absent-setting case: preserved behavior 1's existing `src/sandbox/environment.test.ts` cases already pin that the variable is absent from the spawned environment when no valid setting is loaded, and an include filter cannot create a variable the harness process does not have.

## Out of scope

- Any change to `withJanissaryHome`, the config decoder, or the browser child's allowlist.
- Any other harness: Claude and OpenCode hand their own environment to their commands unchanged, so they need no configuration.
- User or developer documentation under `documentation/`, which is owned by `update-documentation.md`, and help pages, which describe no command, flag, or key binding this fix changes.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` after each implementation step.
2. In a trusted scratch project with the updated standard Codex configuration and a valid `demos.repository` setting loaded at launch, start a Codex harness and have it run `printenv JANISSARY_DEMOS_REPOSITORY`. Expect exactly the configured `owner/name`. With the setting removed or invalid, restart and run the same command. Expect no output and exit status 1. The change is incomplete if a valid setting prints nothing in a Codex shell command, or if a value appears with no valid setting.
3. By reading: confirm the preserved-behavior tests named above still pass unchanged beside the extended filter case, and that the workspaced-agent spec's filter list matches `.codex/config.toml`.
