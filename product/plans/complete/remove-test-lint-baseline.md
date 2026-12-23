# Remove the test lint baseline

**Complexity: 2/10** — 2 production files, 7 requirements, 3 scenarios (p=4.33)

## Goal

Remove the test lint baseline: `eslint-suppressions.json`, the spec text that describes how recorded violations behave, and the playbook steps that maintain it. The file has been empty since #2701 fixed the last recorded violation, so it hides nothing today and lint already reports every violation directly. Keeping the file and its upkeep rules leaves a standing way to hide a new violation, and ten playbooks carry instructions for a file with nothing in it.

## Requirements

1. `eslint-suppressions.json` no longer exists at the repository root (user request: "eslint-suppressions").
2. `npm run lint` passes without the file, with the same warnings as before.
3. No playbook under `ai/tasks/` mentions `eslint-suppressions.json`, pruning it, renaming its entries, or the lint baseline (settled answer: "Remove it from all ten").
4. `product/specs/testing.md` no longer describes a baseline or leftover suppressions, and says nothing about how to handle existing violations of a newly added rule (settled answer: "Say nothing").
5. `product/specs/testing.md` still says that `--fix` never edits a test on behalf of a Vitest rule, under "Test lint", for the one reason that remains: some fixes change what a test checks (settled answer: "Keep it, reword the comment").
6. `product/specs/task-picker.md` no longer says the removal task prunes a lint baseline.
7. No comment or test title in the lint configuration or its test refers to a baseline (settled answers: "Delete that test" and "Delete the sentence").

## Design decisions

- Remove the instructions from the playbooks outright, although the playbooks also ship to other projects. A project that has its own suppressions file loses these tasks' permission to prune it or rename its entries. The user chose this over keeping conditional wording.
- Keep `withoutFix` in `eslint.test-lint.mjs` and every use of it. Only its comment changes.
- Keep every test lint rule at `error`. The comment that justified the severity by the baseline is reworded.
- Delete the test `reports disabled tests as errors so they can be baselined` rather than renaming it. No test then checks that disabled tests are reported as errors rather than warnings. The rule and its severity stay in `eslint.test-lint.mjs`.
- Drop the paragraph on `no-restricted-syntax` sharing one count with the rest of the baseline section, because it only matters when counts are recorded.
- Leave `product/plans/complete/vitest-test-lint-layer.md` as it is. It records what was done then.

## Preserved behavior

1. The Vitest preset keeps reporting on server, client, and script tests. Regression: a rule stops applying to one of the three. Test: `applies the Vitest preset to %s` in `src/eslint-test-lint.test.ts`.
2. With `--fix`, other rules' fixes still apply to test files while Vitest rules offer none. Regression: a fix rewrites a call check, or no fix runs at all. Test: `still applies the fixes of other rules` in `src/eslint-test-lint.test.ts`.
3. An edit to the test lint source invalidates the lint cache. Regression: `--cache` replays reports made before the edit. Test: `puts the test-lint source in the cache key` in `src/eslint-test-lint.test.ts`.
4. The ban on re-exports still applies to server tests. Regression: the determinism selectors replace it. Test: `keeps the re-export ban in server tests beside the determinism rules` in `src/eslint-test-lint.test.ts`.

## Assumptions

1. The baseline holds no entries: `eslint-suppressions.json:1` `{`, followed only by `}`.
2. ESLint loads the file only when it exists, so deleting it needs no flag: `node_modules/eslint/lib/cli.js:422` `fs.existsSync(suppressionsFileLocation)`.
3. No script, CI job, or package script names the file. `package.json` runs `eslint . --cache --concurrency=auto` with no suppressions option.
4. No backlog entry, help page, or documentation page mentions the baseline.

## Existing functionality

1. The test lint itself, in `eslint.test-lint.mjs:7` `import vitest from '@vitest/eslint-plugin';`. It stays, and it does not read the baseline.
2. The "Test lint" section of `product/specs/testing.md`, which already says every rule is reported as an error. It takes over the paragraph on `--fix`.

## Implementation steps

1. **File and lint source.** Delete `eslint-suppressions.json`. Reword the header comment and the `withoutFix` comment in `eslint.test-lint.mjs`. In `src/eslint-test-lint.test.ts`, delete the test about baselining disabled tests and the header comment's sentence about suppressions. Build command: `$janissary/scripts/run.mjs check-diff`.
2. **Specs.** In `product/specs/testing.md`, move the `--fix` paragraph under "Test lint", delete the "Test lint baseline" section, and delete the leftover-suppressions sentence under "Quiet lint wrapper". In `product/specs/task-picker.md`, delete the two sentences on pruning. Build command: `$janissary/scripts/run.mjs check-diff`.
3. **Playbooks.** Remove the exception for the file from the opening paragraphs of `fix-a-bug.md`, `work-an-issue.md`, `resolve-technical-debt.md`, `feature/build-a-feature.md`, `workspace/resolve-conflicts.md`, and `workspace/fix-build.md`. Remove the pruning permission from `hygiene/update-package.md` and `hygiene/update-package-outside-range.md`. Remove the entry rename, its search step, its lint advice, and its report line from `hygiene/improve-namespacing.md`. Remove the prune, its permissions, its check, and its report line from `feature/remove-an-existing-feature.md`. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/eslint-test-lint.test.ts` loses one test and gains none. The rest of the file covers the preserved behaviors above.
- Requirement 2 is verified by a full lint run. Requirements 1 and 3 to 7 are verified by search and by reading the changed files, because `ai/` content takes no automated tests.

## Out of scope

- Any change to which test lint rules apply, or how severe they are.
- A check that stops someone from adding a suppressions file again.
- Dead code that was already there, listed below.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then typecheck, lint, the server and client tests, and `npm run knip`. Lint must report 0 errors and the same 12 warnings as before the removal.

Search everything outside `product/plans/complete/` and `CHANGELOG.md` for `eslint-suppressions`, `prune-suppressions`, `suppress-rule`, `suppress-all`, and `lint baseline`. The only hits allowed are in this plan. Then read each changed playbook paragraph. The edit is incomplete if a sentence still counts an exception that is gone, such as "There are two exceptions", or points at the deleted spec section.

Live check: none. Nothing in the running app uses the baseline, so no app feature was detached.

Dead-code findings recorded with `npm run knip` before the removal. All of them are left alone:

```
Unused files (3)
src/file-grep/filter-worker-entry.ts
src/search/matcher-worker-entry.ts
src/serve-web/main.ts
Unused dependencies (2)
@agentclientprotocol/claude-agent-acp  package.json:115:6
@agentclientprotocol/codex-acp         package.json:116:6
Unlisted dependencies (1)
lightningcss  web/src/stylesheets-minify.test.ts:4:27
Unlisted binaries (3)
opencode  src/harness/delegation/opencode-api.ts
ffmpeg    src/plugins/video/snapshot-ffmpeg.test.ts
ffmpeg    src/plugins/video/snapshot-ffmpeg.ts
Unresolved imports (1)
../protocol-frames.js  src/remote/memory-tabs.test.ts:5:34
Unused exports (10)
NO_ASK_MODEL                                       src/acp/ask-role.ts:12:14
AGENT_MONITOR_SCHEMA_VERSION                       src/plugins/agent-monitor/shared.ts:1:14
isModelPair                   api                  src/plugins/api.ts:478:10
isServeTerminalStatus                    function  src/plugins/serve/shared.ts:65:17
inheritGroupName                         function  src/tab/groups.ts:65:17
RemoteChip                    clientApi            web/src/plugins/api.ts:82:10
diffIcon                      clientApi            web/src/plugins/api.ts:104:145
copyText                      clientApi            web/src/plugins/api.ts:168:10
dragging                                 function  web/src/plugins/roles/roles-dnd.ts:32:17
diffIcon                      clientApi            web/src/shared/icons.ts:41:19
Unused exported types (20)
AskModels                             type  src/acp/ask-role.ts:18:13
AskRoleSettingsReader                 type  src/acp/ask-role.ts:21:13
EffortLevel                           type  src/harness/effort-levels.ts:8:13
CommandsTopicAction        api        type  src/plugins/api.ts:42:15
CommandsTopicSetAction     api        type  src/plugins/api.ts:42:63
ConnectionsTopicAction     api        type  src/plugins/api.ts:43:15
ModelsTopicAction          api        type  src/plugins/api.ts:44:15
ModelsTopicDeleteAction    api        type  src/plugins/api.ts:44:34
TabPluginLaunchReady       api        type  src/plugins/api.ts:46:27
ConnectionsIntent                     type  src/plugins/connections/shared.ts:66:13
RefreshIntent                         type  src/plugins/hosts/shared.ts:15:13
ConnectionsTopicData                  type  src/protocol.ts:24:3
ConnectionsTopicLiveRow               type  src/protocol.ts:25:3
ConnectionsTopicRecordRow             type  src/protocol.ts:26:3
ConnectionsTopicRow                   type  src/protocol.ts:27:3
ConnectionsTopicWindow                type  src/protocol.ts:28:3
RunscriptRowView                      type  src/protocol.ts:105:15
MonitorView                           type  src/protocol.ts:144:3
AppTerminal                clientApi  type  web/src/plugins/api.ts:75:34
AppTerminalOptions         clientApi  type  web/src/plugins/api.ts:75:52
Duplicate exports (2)
isEmptyIntent|isRefreshIntent          src/value-guards.ts
HARNESS_CLONE_DEPTH|AGENT_CLONE_DEPTH  src/workspace/clone-depth.ts
Configuration hints (1)
src/plugins/search/matcher-worker-entry.ts    knip.json  Remove from ignore
```
