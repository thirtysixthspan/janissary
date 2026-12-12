# Handle whole-run duplicate-block warnings in the warning-fix playbook

**Complexity: 2/10** — no production lines, files, or new units; 7 requirements and 3 scenarios (single-file, both-files, full-config) carry p=3.56.

## Goal

`ai/tasks/fix-agent-linter-warnings.md` must handle the `duplicate-block-across-files` warn rule correctly: an agent following the playbook must not record a cross-file cluster as fixed from a single-file rerun that is empty by design, and must leave the extraction remedy alone for the same reason any fix touching more than one file is left alone. The entry in `product/backlog/pull-request.md` on this branch is the work item; this plan corrects the playbook prose only and changes no linter behavior.

## Requirements

1. The playbook states that four rules run at warn severity, matching the four entries set to `warn` in `agent-lint.config.json`, replacing the stale count of three.
2. The playbook carries a recipe for `duplicate-block-across-files` under its by-rule recipes stating that the rule is a whole-run rule whose message lists every occurrence across files, and that its extraction remedy therefore falls under the playbook's leave-alone rule for fixes touching more than one file, so the warning is reported unresolved with every occurrence left unchanged.
3. The playbook carves whole-run rules out of the rerun-just-the-violated-rule-on-just-the-target-file verification: confirmation for such a rule runs the rule over every file the message names together — each occurrence file passed as its own `--file` argument — or over the full configured run, and checks the cluster message itself rather than an always-empty single-file result, and every other place in the playbook that repeats the single-file rerun shape points at that exception instead of restating the narrow form.
4. The existing per-rule recipes for `filler-phrase`, `generic-instruction`, and `duplicate-instruction`, and the severity handling for every rule, stay byte-for-byte unchanged, as the entry requires.
5. Verification demonstrates the behavior the carve-out rests on, using the fixture files in `agent-lint/test-fixtures/duplicate-block-across-files/`: a run naming only one fixture file reports nothing for this rule, while a run naming both fixture files reports the cluster.
6. The unchanged rule tests in `agent-lint/src/rules/duplicate-block-across-files.test.ts` still pass after the playbook edit.
7. The resolved backlog entry is removed whole from `product/backlog/pull-request.md`, leaving every other entry byte-for-byte unchanged.

## Design decisions

1. **The remedy is leave-alone, so the recipe says so directly.** The entry's proposal states the extraction remedy falls under the leave-alone rule for fixes touching more than one file, and the playbook already carries that rule for any multi-file fix. The new recipe names the rule, states the whole-run shape, and routes the warning to the unresolved list without editing the representative file or any other occurrence file, rather than inventing a single-file edit the warning's shape cannot support.
2. **The verification carve-out is general for whole-run rules, with this rule as the named case.** Requirement 3 is written for whole-run rules as a class because the failure mode — an empty single-file rerun mistaken for a fix — belongs to the verification shape, not to one rule id. The recipe for `duplicate-block-across-files` is the concrete instance an agent meets today. This leaves the entry's noted limit intact: a future whole-run rule with a different remedy shape still needs its own recipe.
3. **Existing recipes and severity handling are untouched.** The entry requires leaving them unchanged, so the edits are confined to the warn-rule count paragraph, the single-file rerun references, the Step 4 verification item, and the one inserted recipe. The inserted recipe paraphrases the extraction remedy in the playbook's own words instead of copying the warning message, so the playbook does not itself gain a duplicate-block finding from the quoted remedy.
4. **No automated test is added for the playbook prose.** Testing practices forbid automated coverage of files in the `ai/` tree, so the playbook change is verified by reading, by `npm --silent run check:diff -- --quiet`, by the fixture demonstration in Requirement 5, and by the existing rule tests in Requirement 6.

## Preserved behavior

1. A run selecting a single file reports nothing for `duplicate-block-across-files`; the representative existing test is `reports nothing for a one-file run` in `agent-lint/src/rules/duplicate-block-across-files.test.ts`, and it must keep passing unchanged. The regression this guards against is a single-file result being treated as evidence about a cross-file cluster.
2. A run selecting both fixture files reports the exact block once at the representative occurrence with every occurrence listed; the representative existing test is `reports an exact block in two files once through the registry at warn with the seven NDJSON fields` in `agent-lint/src/rules/duplicate-block-across-files.test.ts`, and it must keep passing unchanged.

## Assumptions

1. `agent-lint.config.json:11` through `agent-lint.config.json:14` set four rules to `warn`: `"duplicate-instruction": "warn"`, `"duplicate-block-across-files": "warn"`, `"filler-phrase": "warn"`, and `"generic-instruction": "warn"`, so the playbook count of three at `ai/tasks/fix-agent-linter-warnings.md:95` (`three rules run at warn severity`) is stale.
2. `agent-lint/src/rules/duplicate-block-across-files.ts:82` declares `check: () => {}` and `agent-lint/src/rules/duplicate-block-across-files.ts:83` declares `checkAll`, so the rule acts only in the whole-run phase and a per-file check reports nothing by construction.
3. `agent-lint/src/rules/duplicate-block-across-files.ts:73` through `agent-lint/src/rules/duplicate-block-across-files.ts:76` build the message with `Occurrences:` followed by every merged occurrence, so the warning text itself names every file a confirmation run must pass together.
4. `ai/tasks/fix-agent-linter-warnings.md:44` already lists `A fix that would touch **more than the one target file**` as a leave-alone condition, and `ai/tasks/fix-agent-linter-warnings.md:55` already restricts edits to the target file, so the recipe can route to that existing rule instead of restating it as a new exception.
5. `ai/tasks/fix-agent-linter-warnings.md:146` shows the scoped rerun shape `node agent-lint/dist/cli.js --config ./agent-lint.config.json --file <target-file> --rule <violated-rule>`, and repeated `--file` arguments replace the configured file list, so passing each occurrence file as its own `--file` argument is the narrowest whole-run confirmation the existing CLI shape supports.
6. `agent-lint/test-fixtures/duplicate-block-across-files/agent-lint.config.json:2` names `"files": ["main.md", "other.md"]` with the rule at `warn`, and both fixture files carry the same block of at least thirty words, so the fixture pair can demonstrate both halves of Requirement 5 without new files.

## Existing functionality

1. The leave-alone rule for multi-file fixes at `ai/tasks/fix-agent-linter-warnings.md:44` (`more than the one target file`) is reused as the routing decision for this recipe; no new safety rule is introduced.
2. The scoped rerun command at `ai/tasks/fix-agent-linter-warnings.md:146` (`--file <target-file> --rule <violated-rule>`) is reused with repeated `--file` arguments naming every occurrence file, and with the full configured run as the alternative the entry allows.
3. The Step 4 meaning review and the Step 5 full-run loop at `ai/tasks/fix-agent-linter-warnings.md:181` already route every correction through Step 4, so carrying the whole-run exception into those references keeps one verification definition instead of a second one.

## Implementation steps

Each step ends with `$janissary/scripts/run.mjs check-diff` as its build command, run through `npm --silent run check:diff -- --quiet`, and failures are fixed before moving on.

1. Correct the warn-rule count and its surrounding sentences in Step 2 of `ai/tasks/fix-agent-linter-warnings.md`: `three` becomes `four`, the future-rule sentence gains the whole-run qualification that verification follows the Step 4.3 exception, and the rerun bullet that repeats the single-file shape points at that exception. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Carve whole-run rules out of the Step 4 verification item in `ai/tasks/fix-agent-linter-warnings.md`: retitle the item so the exception is visible, keep the existing single-file command and its confirmation paragraph for per-file rules, add the whole-run confirmation passage requiring every file the message names together or the full configured run and requiring the cluster message itself to be checked, and carry the same exception into the Step 5 new-warning reference and the closing narrow-run paragraph. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Insert the `duplicate-block-across-files` recipe in the by-rule recipes, after the `duplicate-instruction` recipe and before the `Any other warn-severity rule` fallback, stating the whole-run shape, the multi-file occurrence list in the message, the extraction remedy, and the leave-alone routing from Requirement 2. Leave the three existing recipes and the fallback byte-for-byte unchanged. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

No new automated tests. The change touches one markdown playbook under `ai/`, and testing practices state that automated coverage of the `ai/` tree must not be added; the playbook is verified by reading and by the checks in Verification. The existing tests named under Preserved behavior run unchanged and must stay green.

## Out of scope

1. Any change to the rule, its clustering, its message, the linter engine, or `agent-lint.config.json` severities, including the warn severity of `duplicate-block-across-files` itself.
2. The second entry in `product/backlog/pull-request.md`, which asks for a direct whole-run message-count test case; it stays in the backlog untouched.
3. Any change to `product/specs/agent-lint.md`: the spec already states that a single-file run reports nothing for this rule and that the message lists the merged occurrences, and this fix changes playbook instructions rather than linter behavior, so no spec sentence changes. No help page describes a command, flag, or key binding changed here.
4. Any edit under `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

1. `$janissary/scripts/run.mjs check-diff` through `npm --silent run check:diff -- --quiet` exits clean after each implementation step and at the end, linting the edited playbook without new warnings from the added prose.
2. Read the edited playbook end to end and confirm the three existing recipes, the fallback recipe, and every severity statement are unchanged in the diff, and that the count, recipe, and verification carve-out match Requirements 1 to 3.
3. Build the linter with `npm run build:agent-lint`, then run the rule over the fixture pair both ways: with `--file main.md` alone against `agent-lint/test-fixtures/duplicate-block-across-files/agent-lint.config.json` it reports nothing and exits 0, and with `--file main.md --file other.md` together it reports one cluster naming both files and both occurrences at similarity 1.00. A result that reports a cluster on the single-file run, or nothing on the two-file run, would show the carve-out rests on a false premise.
4. Run the unchanged rule tests with `npm --prefix agent-lint run test -- src/rules/duplicate-block-across-files.test.ts` and confirm every case passes, including the two representative tests named under Preserved behavior.
5. Run `npm run lint:agents` and confirm no new finding with its representative in `ai/tasks/fix-agent-linter-warnings.md` appears beyond the baseline representative findings already present before the edit.
