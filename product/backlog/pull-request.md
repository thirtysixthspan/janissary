<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the type contract gap where a batch answer resolves as a record while register still promises only a string or string array.

Existing Issue: In src/questions.ts, register returns Promise<string | string[]> and each queued entry's resolver is typed (value: string | string[]) => void, but a batch settles through finish with a Record<string, string | string[]> answer that is forced past that type by a cast. Severity: 6/10

Existing Risk: 5/10 - A caller that trusts the declared return type treats a batch's resolved value as a scalar or list, so per-question answers can be dropped or misformatted without the compiler flagging anything.

Proposal Risk: 2/10 - The answer shape becomes explicit in the public types, so every consumer must narrow or handle the record, and the remaining work is confined to the register signature, the resolver type, and the executor's formatting call.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "widen the question register result type to include batch answer records". In src/questions.ts, widen QueuedQuestion.resolve from (value: string | string[]) => void to (value: QuestionAnswer) => void, change register's return type to Promise<QuestionAnswer>, and remove the `value as string | string[]` cast in finish so the compiler checks what the promise actually resolves to. Update the one production consumer of the awaited result in src/mcp/executor.ts, which passes the value to formatQuestionAnswer in src/shared/question-choice.ts; widen that formatter's parameter to QuestionAnswer and keep the string case unchanged while serializing a record with JSON.stringify. Leave null cancellation and the single-question validation path untouched; the existing cancellation and single-question cases in src/questions.test.ts, src/mcp/executor.test.ts, and src/remote/mcp-relay.test.ts cover them and must keep passing without edits. Add a case in src/questions.test.ts that registers a batch, answers it, and asserts the awaited promise resolves to the exact record passed to answer, so the corrected contract is pinned.
