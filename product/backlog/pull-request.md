<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the pull request description's claim that the question command module keeps the single-question symbols public through aliases.

Existing Issue: The description says the single-question usage text, token dispatcher, and parsed-question type stay public on the question command module, but that module now only imports them from the shared single-question module and re-exports none of them. Severity: 5/10

Existing Risk: 4/10 - A reviewer or agent who follows the description looks for these names on the command module, finds them missing, and either re-adds aliases the repair removed or misreads which module owns the grammar.

Proposal Risk: 2/10 - The description and the code agree once the sentence names the defining module, though a later edit could restore aliases without the description noticing.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "correct the description's claim that the question command module re-exports the single-question symbols". Rewrite the sentence in the description's "What" paragraph that says the usage text, token dispatcher, and parsed-question type stay public on the question command module, so it says they are defined in the shared single-question module and imported directly by their callers, with the command module re-exporting none of them, as the direct-imports repair plan records. Replace its line-range anchor with a path-only reference to the shared single-question module. Make no code change. Verify by reading the import header of the question command module at HEAD, confirming it exports none of the three names, and checking that the rewritten sentence matches.


* Correct the pull request description's claim that the batch form wraps Tab with the tabbable library.

Existing Issue: The description says the batch form's Tab wrap uses tabbable with its display check disabled, but that dependency is gone at HEAD and the wrap is a hand-written step-level handler built on the form-tab-stops module. Severity: 5/10

Existing Risk: 4/10 - A reviewer judging the Tab behavior against the description assumes a third-party focus library with its own visibility and shadowed-radio rules, and misjudges which controls the wrap can reach.

Proposal Risk: 1/10 - Once the description names the hand-written wrap and its selection rules, the description matches the code and no dependency remains to drift.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "replace the description's tabbable claim with the hand-written batch Tab wrap". In the description's "What" paragraph and its "Two structural choices" paragraph, replace the sentence naming tabbable and its display-check option with one stating that the batch form's step-level Tab wrap is handled by the form-tab-stops module in the shared questions feature, which selects enabled input, select, textarea, and button controls with a non-negative tab index and skips unchecked radios whose group has a checked choice. Name the batch form module's Tab handler and the form-tab-stops module by path. Make no code change. Verify by searching HEAD for tabbable across the source trees and package.json, which should match nothing, and by reading the form-tab-stops module.


* Re-point the pull request description's question-tool anchors to the current batch refusal and validator declarations.

Existing Issue: The description's anchors for the flat questions array refusal and the mixed-call refusal name lines in the MCP question tool module that no longer hold those declarations, because a later refactor in this pull request shifted them and nothing re-pointed them. Severity: 3/10

Existing Risk: 3/10 - A reader following the anchor lands on unrelated code and cannot confirm the exact refusal text, so the claim looks unverifiable.

Proposal Risk: 1/10 - Current anchors let a reader confirm the refusal and the validator directly, though further line drift will recur until anchors name a symbol.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "re-point the description's question-tool anchors after the MCP refactor". In the description, replace the anchors that name the flat questions array refusal and the mixed-call refusal with path references to the MCP question tool module's batch reader and its exported validator, confirmed by reading that module at HEAD. Keep every other anchor, which already resolves, unchanged. Make no code change. Verify by reading each cited location at HEAD and confirming it holds the named declaration.


* Ignore Enter keydown events that belong to an input-method composition in the batch step handler.

Existing Issue: The batch form's Enter handler advances or submits the step on every Enter keydown, including the keydown that commits an input-method composition, while the panel's Escape handler already skips composition events. Severity: 6/10

Existing Risk: 6/10 - A user typing with an input method who presses Enter to confirm a candidate moves past the step or submits it with the text not yet committed, so the recorded answer is partial or the step changes unexpectedly.

Proposal Risk: 2/10 - A one-condition guard in the step key handler removes the hazard, leaving only a platform-specific check to keep current.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "ignore composition Enter in the batch step handler". In the batch form module's step-level key handler, return early when the native keyboard event reports that composition is active (isComposing true, or keyCode 229), mirroring the composition check the question panel's Escape handler already uses, and leave the existing button exclusion and disabled-step guard in place. Add tests to the batch form's test module: an Enter keydown with composition active on the ask answer field and on a typed-answer field sends no draft and no answer and leaves the step unchanged, and a plain Enter with composition inactive still advances. Make no change to the Escape handling or to the single-question forms.


* Reconcile the MCP and agent-question specs' batch refusal claim with the schema's own input-validation errors.

Existing Issue: The MCP server spec and the agent-questions spec say any malformed batch, including a non-list questions value or a top-level kind or question, is refused with exactly the batch refusal text, but the schema the tool registers refuses a non-array questions, an unknown kind, or a non-string question with the SDK input-validation error before that text can appear. Severity: 4/10

Existing Risk: 4/10 - A client or agent that matches on the exact batch refusal text misses the schema-layer errors, and a reader of the spec expects one refusal for every bad batch shape.

Proposal Risk: 2/10 - Once the spec states which refusals come from the schema and which from the validator, the documented behavior matches the code, though the relay path that returns the batch text for those values still differs from the local path.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "make the batch refusal spec text match the schema-layer input-validation split". Rewrite the batch refusal bullet in the MCP server spec and the matching sentence in the agent-questions spec so that wrong-shape values (a non-array questions, an unknown kind, or a non-string question) get the input-validation error, and shape-valid malformed batches, including one that also gives a top-level kind or question, get the batch refusal text, as the MCP schema paragraph and the mcp-spec-optional-kind-and-question repair plan describe. Make no code change. Verify by reading the schema registration in the MCP tool definition module and the MCP server spec's schema paragraph, and confirming the rewritten text matches both.


* Refuse a defaultOption on batch approve and pick items instead of silently dropping it.

Existing Issue: A batch item of kind approve or pick that carries a defaultOption is accepted and the field is discarded without refusal, while an ask item with a non-string defaultOption is refused, and the MCP spec says defaultOption must be a string. Severity: 3/10

Existing Risk: 3/10 - A caller sends a prefill it believes applies, and the step silently opens without it, so the caller cannot tell its prefill was ignored.

Proposal Risk: 1/10 - Refusing the field on the two kinds that take no prefill from it gives a rule the caller can see fail, and matches what the single approve call already does.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "refuse a defaultOption on batch approve and pick items". In the MCP question tool module's batch item reader, refuse the whole batch with the batch refusal text when an approve or pick item carries a defaultOption, since neither kind takes a prefill from that field. Keep the ask prefill type check and the single-call behavior unchanged. Add cases to the MCP question tool test module: a batch approve item and a batch pick item each carrying a defaultOption return exactly the batch refusal text, and an ask item carrying a string prefill is still accepted. Verify that the existing batch accept and ask prefill tests still pass unchanged.


* Make the prototype-key tests use a null-prototype answer record and a JSON round trip.

Existing Issue: The prototype-key tests for the batch validator and the batch steps module build ordinary-prototype records and check only the serialized string, so they do not exercise the null-prototype record and the JSON round trip that the repair plan names. Severity: 3/10

Existing Risk: 3/10 - A later change that returns the answer through a path that drops or rewrites an own __proto__ key on a null-prototype record would still pass both tests.

Proposal Risk: 1/10 - Testing the named record shape and round trip pins the validator and the step assembly on the same input a caller sends.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "make the prototype-key tests use a null-prototype record and a JSON round trip". In the batch validator's test module, build the answer record with a null prototype and an own __proto__ key instead of Object.fromEntries, and keep its existing acceptance and refusal assertions. In the batch steps test module of the shared questions feature, after JSON.stringify, parse the output and assert the parsed object owns __proto__ with the same value as before. Make a test-only change with no production code changes. Verify by reading both test modules after the change and confirming each named construction and round trip is present.


* Remove the unreachable batch-id reseed effect from the batch form and rely on the panel key.

Existing Issue: The batch form's effect that reseeds state when the batch id changes can never run its body, because the panel keys the form by the question id so each batch id mounts a new form, and the effect is dead code the diff adds. Severity: 3/10

Existing Risk: 3/10 - A maintainer reads the effect as the reset mechanism and later removes the key or changes it, expecting the effect to reseed, and stale step or answers survive into the next batch.

Proposal Risk: 1/10 - Deleting the effect leaves one reseed mechanism, the keyed mount, and the remount tests keep pinning it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "remove the unreachable reseed effect and its seeded-id ref from the batch form". In the batch form module, delete the effect and the ref that exists only for it, keeping the mount-time seed from the draft. Add a short comment at the question panel's keyed batch render naming the key as the reseed mechanism. Confirm no other code reads the ref. The existing seed-on-mount and remount tests in the batch form and question panel test modules must keep passing unchanged, since the key already remounts the form per batch id.


* Share the batch steps' choose and pick input guards with the batch form instead of re-deriving them.

Existing Issue: The batch form's selected-answer helper re-derives the choose and pick input shape checks inline while the batch steps module keeps equivalent guards private, so the shape of each step input is known in two places. Severity: 3/10

Existing Risk: 3/10 - A change to a step input's shape updated in one place leaves the other stale, so the enable gate and the focus rule can disagree about whether a step has an answer.

Proposal Risk: 1/10 - One exported guard per input kind removes the second copy, so the gate and the focus rule read the same predicate.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "export the batch steps' input guards and use them in the batch form". In the batch steps module, export the choose-input and pick-input guards that are currently private, and in the batch form module replace the inline checks in the selected-answer helper with them, preserving the rules that a choose step has a selection other than empty and a pick step has a checked label or a custom checked state. Also reuse the batch steps module's pick-question helper in the batch step fields module rather than re-spreading the question object there. Keep behavior identical. The existing batch steps, batch form, and batch step fields test modules cover enablement and focus for both kinds and must pass unchanged.


* Build the MCP batch item's optional fields from one shared mapping instead of a hand-copied list.

Existing Issue: The MCP batch item reader copies the five optional question fields one by one rather than reusing the optional-field helper the serializers share, so a field added to the validator is silently dropped from batch items, and the ask prefill check sits outside the shared validator. Severity: 3/10

Existing Risk: 3/10 - A future optional field added to the single-question validator reaches single calls but is silently dropped from batch items, and the failure shows up only when a batch caller notices the missing field.

Proposal Risk: 1/10 - One mapping used by the reader and the serializers means a new field is added in one place, and a test on the round trip catches a drop.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "build batch item optional fields from one shared mapping in the MCP question tool". In the MCP question tool module, have the batch item reader take the optional fields from the validator's result through a helper shared with the serializers, and move the ask prefill type check into the validator path only if single-call results stay unchanged. Keep every refusal text and result unchanged. Add a case to the MCP question tool test module that a batch pick item's max and defaultOptions and a batch choose item's choices and defaultOption reach the registered item. Verify that the existing batch accept, ask prefill, and non-string prefill refusal tests still pass unchanged.


* Correct the pending batch view's comment that says validation lands later.

Existing Issue: A comment on the pending batch view's question list says validation lands later, although both batch entry points already run the shared batch shape check before registering. Severity: 2/10

Existing Risk: 3/10 - A reader trusts the comment, assumes the list reaches the panel unchecked, and adds redundant guards or treats an empty list as a case the view must handle.

Proposal Risk: 1/10 - A comment that states the shared shape check runs before registration matches the code and removes the misleading hint.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "correct the pending batch view comment to say the list is validated before registration". In the protocol tab module, replace the comment on the pending batch view's questions field so it states that the list is checked by the shared batch shape check at both the command and MCP entry points before a batch is registered, so an empty list never reaches the panel. Make a comment-only change.


* Document the typed batch ask prefill in the question help page.

Existing Issue: The in-app question help never shows the ask segment's typed prefill option inside a batch, though the agent-questions spec and the batch command parser both support it. Severity: 3/10

Existing Risk: 3/10 - A user cannot discover that a typed batch step can start with prefilled text, so the feature goes unused and typed batches are retyped in full each time.

Proposal Risk: 1/10 - The help page then shows the option with its parsing rule, so readers meet the feature where they look.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "document the typed batch ask --default prefill in the question help page". In the question help page's batch section, add one example that places the ask prefill option directly after a batch ask question, followed by one sentence saying the text prefills that step's field and is submitted unless changed. Check the example against the batch command parser's ask branch, which reads the prefill only when the flag directly follows the question. Keep the existing syntax and MCP text unchanged, and leave the command inventory unchanged.


* Qualify the MCP spec's empty-question refusal bullet to the ask and approve kinds.

Existing Issue: The MCP server spec's empty-question refusal bullet names no kind, so it reads as covering a blank choose question, which the next bullet answers with the choose text. Severity: 2/10

Existing Risk: 3/10 - A reader expects the empty-question text for a blank choose or pick question and writes a client that matches the wrong refusal.

Proposal Risk: 1/10 - A bullet limited to ask and approve matches the schema and validator behavior and leaves choose and pick to their own bullets.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "qualify the MCP spec's empty-question refusal to the ask and approve kinds". In the MCP server spec's refusal list, change the empty-question bullet so it says a blank or missing question on ask or approve returns the empty-question text, and leave the choose and pick bullets naming their own texts. Make a documentation-only change, and verify by reading the MCP question tool module's empty-question assignment, which applies to ask and approve only.


* Qualify the description's claim that Next moves focus to the next step's first control.

Existing Issue: The description says Next moves focus to the next step's first control, but the focus rule moves it to Next when the next choose or pick step already has an answer selected. Severity: 2/10

Existing Risk: 3/10 - A reviewer checking the typed example expects focus on the first option of the next step and finds it on Next, so the example looks unverified.

Proposal Risk: 1/10 - A sentence naming both cases matches the focus rule the tests pin.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2279 "qualify the description's focus claim after Next by step kind and answer state". In the description's paragraph on the custom-answer example, rewrite the focus sentence so it says Next moves focus to the next step's first control, or to Next when that step already has an answer, and name the batch form's focus rule and the test module that pins it by path. Make no code change.
