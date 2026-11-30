<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Handle the new batch question form in the tab command-line dispatcher

Existing Issue: The question command's dispatch predicate still lists only ask, approve, choose, and pick, so a typed `question batch ...` command is classified as unknown even though the shared parser and the ACP command-line predicate accept the batch form. Severity: 6/10

Existing Risk: 6/10 - A human who types a batch command into a tab's command line gets the unknown-command reply and no panel, while the in-application usage text and agent primer advertise a form that this path cannot run.

Proposal Risk: 2/10 - Adding the form to the predicate and pinning it with tests makes the existing shared parser reachable from the command bar without changing how any command is parsed.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "recognize the question batch command in the tab command dispatcher". In `src/commands/question.ts`, add `batch` to the alternation in the `match` predicate of the exported `command` and add a representative `question batch --id a --header A ask "Q"` sample to `samples`. In `src/commands/question.test.ts`, extend the existing `match` tests to assert true for lower- and upper-case batch lines and false for a near miss such as `question batching`, and add a dispatch test that runs a batch through `managers.command.dispatchLineWithOutput` and resolves its id-keyed answer, mirroring the pick dispatch test there. The parser in `src/question-batch-command.ts`, `runQuestionCommand` and `registerQuestion` in `src/question-command.ts`, and `register` in `src/questions.ts` already support the batch shape and need no change. Update `help/question.md` and the command-line sentence in `product/specs/agent-questions.md` so the batch form is listed among the commands a human can type. Verify the four existing single-question forms still dispatch and answer unchanged.


* Remove the circular import debt between the question command entry and the new batch parser

Existing Issue: The new batch parser imports the single-question dispatcher and usage text from the question command module while that module imports the batch parser back, leaving a two-module cycle whose bindings are safe only because they are read inside functions at call time. Severity: 4/10

Existing Risk: 4/10 - A future top-level use of either imported binding or a toolchain that evaluates modules differently breaks initialization, and the repository's `import-x/no-cycle` rule cannot currently detect new cycles on its own.

Proposal Risk: 2/10 - Moving the shared dispatcher, usage text, and parsed-question types into a neutral module leaves both entry points importing in one direction only, with no command behavior change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "break the circular import between the question command and the batch parser". Extract `dispatchQuestionTokens`, `QUESTION_USAGE`, and the single-question parsed types (`ParsedQuestion`, `ParsedChooseQuestion`, `ParsedPickQuestion`, `ParsedSingleQuestion`) from `src/question-command.ts` into a new neutral module such as `src/shared/question-single.ts`, then import them from there in both `src/question-command.ts` and `src/question-batch-command.ts`; keep `parseQuestionCommand`, `runQuestionCommand`, `isQuestionCommandLine`, and `QUESTION_PRIMER` as the top-level entry in `src/question-command.ts`. Preserve the existing public exports and parsing behavior so callers such as `src/commands/question.ts`, `src/acp/tool-table.ts`, and `web/src/plugins/shell/markdown-block.test.ts` see no change. Verify with the repository's documented out-of-band circular-import check that no cycle remains, and confirm the tests in `src/question-command.test.ts` and `src/question-batch-command.test.ts` pass unchanged.
