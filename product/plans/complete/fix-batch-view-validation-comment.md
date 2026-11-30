# Correct the pending batch view comment on question validation

**Complexity: 2/10** — ~2 added lines, 1 file, 6 requirements, no tests or new units (p=3.49)

## Goal

The comment on the `questions` field of the pending batch view says validation lands later. That is no longer true: both batch entry points already run the shared batch shape check before a batch is registered. A reader who trusts the comment may add redundant guards or handle an empty list the view never receives. This plan rewrites the comment so it states what the code does now. No behavior changes.

## Requirements

1. The comment above `questions` on `PendingBatchView` in `src/protocol/tab.ts` no longer says that validation lands later. The current text is "empty is allowed at the type level, validation lands later".
2. The comment names the shared batch shape check, `validateBatchShape`, as the check that runs before a batch is registered.
3. The comment names both entry points that run it: the question command and the MCP question tool.
4. The comment states that an empty list is refused before registration, so the panel never receives one.
5. The comment keeps the true note that the type itself allows an empty array.
6. The change touches no code, type, or test. Only the comment text changes.

## Design decisions

- The fix is a comment-only edit. The validation already exists at the entry points, so the only defect is the stale sentence.
- The comment names the entry points rather than `Questions.register` or the tab view, because neither validates. `Questions.register` in `src/questions.ts` trusts its callers, and the tab view passes the list through `toPendingBatchView` unchanged (Assumption 3 and 4).
- No spec or help change. The comment describes no user-visible behavior, so no spec prose changes.

## Preserved behavior

1. An empty batch is refused by the shape check and never registered. Negative assertion: an empty list must not pass `validateBatchShape`. Pinned by the existing test "refuses an empty batch" in `src/shared/question-batch.test.ts`.
2. A malformed batch on the question command returns usage and registers nothing. Negative assertion: a malformed batch must not reach `questions.register`. Pinned by the existing test "returns usage without registering a malformed batch" in `src/question-batch-command.test.ts`.
3. A valid batch is still registered on the resolved tab. Negative assertion: a valid batch must not be dropped or re-routed. Pinned by the existing test "registers a batch on the resolved tab and returns compact JSON object text" in `src/mcp/executor.test.ts`.

## Assumptions

1. The stale sentence is at `src/protocol/tab.ts:128`, quoted as "empty is allowed at the type level, validation lands later".
2. The question command refuses an empty or invalid batch before registering it. `src/question-batch-command.ts:59` quotes "if (segments.length === 0) return { error: QUESTION_USAGE };", and `src/question-batch-command.ts:66` quotes "const valid = validateBatchShape(questions);". `src/question-command.ts:51` returns the parse error before `registerQuestion` runs, and `registerQuestion` calls `questions.register` at `src/question-command.ts:45`.
3. The MCP question tool refuses an empty or invalid batch before registering it. `src/mcp/question-tool.ts:143` quotes "if (validateBatchShape(items) === undefined) return refusal;", and `src/mcp/handler.ts:22` quotes "const validated = validateQuestionArgs(args as Record<string, unknown>);". The executor at `src/mcp/executor.ts:28` registers only validated args. The remote relay at `src/remote/mcp-relay.ts:20` validates the same way.
4. `Questions.register` does no shape check. `src/questions.ts:57` quotes "register(request: QuestionRequest | BatchQuestionRequest, signal?: AbortSignal, onWithdraw?: () => void)", and its body only queues the entry. The tab view at `src/tab/view-operations.ts:39` quotes "pendingQuestion: managers.questions.pendingFor(tab.label)", and `src/questions.ts:81` returns `toPendingBatchView(entry)` unchanged.

## Existing functionality

1. The shared shape check, quoted as "export function validateBatchShape(items: BatchQuestion[])" in `src/shared/question-batch.ts`. It refuses an empty list, blank or duplicate ids, and blank or over-long headers.
2. The command-side parser, quoted as "export function parseQuestionBatchCommand(tokens: string[])" in `src/question-batch-command.ts`, which already calls the shape check.
3. The MCP argument reader, quoted as "function readBatch(args: Record<string, unknown>)" in `src/mcp/question-tool.ts`, which already calls the shape check.

## Implementation steps

1. In `src/protocol/tab.ts`, replace the single-line comment above the `questions` field of `PendingBatchView` (line 128) with a comment of at most two lines. It states that the type allows an empty list, that the question command and the MCP question tool both refuse one through `validateBatchShape` before the batch is registered, and that the panel therefore never receives an empty list. Keep it in the file's comment style: concise, factual, no task or history references, no AI attribution.
2. Run `$janissary/scripts/run.mjs check-diff` and confirm it passes. The change is a comment, so no lint, typecheck, or test should move.

No other file changes. The file stays under the 200-line `max-lines` limit because comment lines are not counted.

## User interface

None. The change alters no surface the user sees or operates.

## Tests

This plan changes no application behavior and introduces no code. No new tests are added. Existing tests pinned by Preserved behavior must keep passing under `$janissary/scripts/run.mjs check-diff`.

## Out of scope

- The other pull-request backlog entries (help for the typed ask prefill, the MCP spec empty-question bullet, and the description focus claim). They stay in `product/backlog/pull-request.md`.
- Adding validation to `Questions.register` or to the tab view. Neither is changed.
- Spec and help updates. The comment alters no user-visible behavior.
- Any change to `src/questions.ts`, `src/tab/view.ts`, or the shared validators.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff` and confirm it is green.
2. Reading-based check: open `src/protocol/tab.ts` near line 128 and confirm the comment no longer contains "validation lands later" and names `validateBatchShape`, the question command, and the MCP question tool. Then open `src/question-batch-command.ts:66`, `src/mcp/question-tool.ts:143`, and `src/mcp/handler.ts:22` and confirm each still runs the shape check before registration, which is what the comment claims. A failure would be a comment that names a check a reader cannot find in those lines, or a comment that still says validation is deferred.
