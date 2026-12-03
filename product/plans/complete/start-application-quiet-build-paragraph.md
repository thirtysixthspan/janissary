# Align the start task's build paragraph with the quiet build alias

**Complexity: 2/10** — guidance-only change with zero production-code lines or files edited; 11 requirements and 5 test scenarios give p=3.99.

## Goal

The canonical plan migrated `ai/tasks/workspace/start-application.md` Step 3 to the quiet build alias, but the "Janissary, specifically" build paragraph still names the detailed build and tells the agent to build with it. An agent reading that paragraph runs the verbose `tsc` and `vite` build and floods its context, which is the exact problem this pull request removes. Align the paragraph with the alias while leaving the app facts and every other line of the playbook intact, and pin the spelling with the existing guidance test so the residue cannot return.

## Requirements

1. "its 'Janissary, specifically' paragraph still says the build is `npm run build`": the paragraph's opening sentence names `npm --silent run build:quiet` as the build instead of `npm run build`.
2. "and tells the agent to build": the paragraph's closing instruction runs `npm --silent run build:quiet` instead of saying only "Build".
3. "Keep the explanation that the build compiles the server and then the web app": the paragraph retains "`tsc`, then `vite build`".
4. "the facts about `dist/` and `web/dist/` being ignored": the paragraph retains that both directories are in `.gitignore` and that a build rewrites no tracked file.
5. "the distinct `npm run build:web` string quoted from the app's boot error": that backticked string remains in the paragraph and still names the boot error.
6. "leave Step 3 and the rest of the playbook unchanged": Step 3 keeps its `npm --silent run build:quiet` spelling and no other line of the playbook changes.
7. "extend the assertion that currently only requires this file to contain the quiet spelling so that the build paragraph itself names `npm --silent run build:quiet`": the guidance test isolates the build paragraph and asserts that spelling inside it.
8. "the file no longer contains the exact backticked detailed `npm run build`": the guidance test rejects the backtick-delimited detailed spelling across the whole file.
9. "while still allowing the separate `npm run build:web` reference": the whole-file rejection does not reject the backtick-delimited `npm run build:web` string.
10. "read the full file rather than only the edited paragraph": the detailed-spelling assertion runs against the whole file, not just the edited paragraph.
11. "no production code changes": no script implementation, source file, spec, help page, or user/developer documentation changes.

## Design decisions

- The edit is confined to the single "Janissary, specifically" build paragraph. Only the command it names and its instruction to build change; the compiler and web-build explanation, the ignored-`dist` facts, and the boot-error string are facts about the app and stay verbatim.
- Step 3 already names `npm --silent run build:quiet`, so the paragraph is brought to the spelling the playbook already uses rather than introducing a new form.
- The guidance test is extended in place inside its existing case, using the existing `readProjectFile` helper. No new test file or test framework setup is introduced.
- The whole-file negative assertion matches the backtick-delimited `` `npm run build` `` form, so the distinct `` `npm run build:web` `` boot-error string is preserved rather than rejected.
- This is a guidance-only repair: no application behavior, script implementation, spec, help, or documentation page changes.

## Preserved behavior

1. The `build:quiet` alias still runs the production build with no npm launch banner; this change must not touch `package.json` or `scripts/quiet-npm.mjs`, and the `prints one status line and keeps the npm banner and tool output in the log` case in `scripts/quiet-npm.test.mjs` keeps passing.
2. The seven original package.json command strings stay unchanged; no alias definition is rewritten, and the `keeps the seven original command strings unchanged` case in `scripts/quiet-npm.test.mjs` keeps passing.
3. The detailed commands used by people and CI stay detailed, with `:quiet` absent from every CI job; the `keeps the detailed runner command and the full CI commands intact` case in `scripts/agent-guidance.test.mjs` keeps passing.
4. `ai/tasks/workspace/fix-build.md` keeps its quiet build spelling; the `names the quiet diff, build, and gate in the build-repair and conflict playbooks` case in `scripts/agent-guidance.test.mjs` keeps passing.

## Assumptions

1. `package.json:10` defines `"build:quiet": "node scripts/quiet-npm.mjs build"`, the alias the paragraph must name.
2. `package.json:9` defines `"build": "tsc && npm run build:web"`, so the paragraph's "`tsc`, then `vite build`" explanation remains accurate after the command spelling changes.
3. `ai/tasks/workspace/start-application.md:101` already uses `npm --silent run build:quiet` in Step 3, making that the playbook's established spelling.
4. `scripts/agent-guidance.test.mjs:7` defines `readProjectFile`, the helper the strengthened assertion uses, and line 110 holds the weak assertion to extend.
5. `product/specs/testing.md:69` already states that playbooks call each quiet alias as `npm --silent run <script>:quiet`, so no spec change is needed for this prose-only alignment.

## Existing functionality

1. `package.json:10` defines the `"build:quiet"` alias that the paragraph is to name.
2. `scripts/agent-guidance.test.mjs:7` defines the `readProjectFile` helper for reading guidance files in regression tests.
3. `scripts/agent-guidance.test.mjs:110` already asserts that `start-application.md` contains `npm --silent run build:quiet`, the assertion this plan strengthens rather than replaces.
4. `scripts/agent-guidance.test.mjs:218` uses `expect(fixBuild).not.toContain('`npm run build`')`, the existing whole-file negative-assertion pattern this plan mirrors.
5. `product/specs/testing.md:67` owns the "Quiet checks in agent playbooks" contract this repair aligns with.

## Implementation steps

1. In `ai/tasks/workspace/start-application.md`, edit only the "Janissary, specifically" build paragraph (the one beginning "**The build is ...**"). Change its opening sentence to name `npm --silent run build:quiet` as the build and its closing "Build, then confirm ..." instruction to run `npm --silent run build:quiet`, leaving the "`tsc`, then `vite build`" explanation, the `.gitignore` facts about `dist/` and `web/dist/`, and the `npm run build:web` boot-error string verbatim. Leave Step 3 and every other line untouched. Build command: `npm --silent run check:diff -- --quiet`.
2. In `scripts/agent-guidance.test.mjs`, strengthen the existing start-application assertion in the `switches routine agent checks to the exact quiet spellings` case. Read the file once with `readProjectFile`, isolate the paragraph beginning "**The build is ", assert that paragraph names `npm --silent run build:quiet` and retains `npm run build:web`, and assert across the whole file that the backtick-delimited `` `npm run build` `` no longer appears while `npm --silent run build:quiet` does. Keep every other assertion in that case and the rest of the file unchanged. Build command: `npm --silent run check:diff -- --quiet`.

## User interface

1. No user interface surface is modified. This change touches agent guidance prose and its regression test; it adds no command, flag, key binding, screen, or interactive state.

## Tests

1. Requirement 1: the guidance test asserts the isolated build paragraph names `npm --silent run build:quiet`.
2. Requirements 2 and 6: reading the playbook straight through confirms the paragraph's instruction and Step 3 both name the quiet alias and no other line changed.
3. Requirements 3 through 5: the paragraph still contains `tsc`, then `vite build`, the `dist/` and `web/dist/` ignore facts, and the `npm run build:web` boot-error string.
4. Requirements 7 through 10: the guidance test asserts the quiet spelling in the paragraph, rejects the backtick-delimited detailed spelling across the whole file, and keeps the `npm run build:web` reference.
5. Requirement 11: all existing `agent-guidance`, `quiet npm aliases`, and `quiet status lines` cases stay green, confirming no production behavior moved.

## Out of scope

- No Step 3 changes and no changes to the compiler/web-build explanation, the ignored `dist/` facts, or the distinct `npm run build:web` boot-error string.
- No changes to `.github/workflows/ci.yml` job commands or to the generic detailed runner documentation in AGENTS.md.
- No production code changes under `src/`, `web/src/`, or `scripts/` other than the guidance assertion.
- No spec, help, `documentation/user-documentation/`, or `documentation/developer-documentation/` edits.
- No pull request title or description change, and no backlog entry other than the resolved one.

## Verification

Run `npm --silent run check:diff -- --quiet`; it must pass. Then read `ai/tasks/workspace/start-application.md` straight through: the only build command an agent is told to run is `npm --silent run build:quiet`, while Step 3, the `tsc` then `vite build` explanation, the `dist/` and `web/dist/` ignore facts, and the `npm run build:web` boot-error string remain exactly as before, and no backtick-delimited `` `npm run build` `` survives. Run `npm --silent run test:diff:server -- scripts/agent-guidance.test.mjs` and confirm the strengthened case passes alongside the existing detailed-command cases.
