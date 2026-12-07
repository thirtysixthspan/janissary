<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Block a delegated write while the child tab has an ordinary question pending, not only while the run record shows a caller-routed one.

Existing Issue: The delivery gate calls a run blocked only when the record holds a caller-routed clarification, a resume instant, or one of the two waiting statuses, while a question opened on the child tab through the ordinary panel is registered in the question manager and leaves no mark on the run record, so the gate can decide the harness is ready and type a follow-up into a child that is waiting on an answer. Severity: 4/10

Existing Risk: 5/10 - Whether a follow-up is written during a panel question is left to the busy heuristic guessing the screen right, and when it guesses wrong the follow-up lands in the child's input out of order or is lost when the panel closes, with the caller's acknowledgement saying nothing about it.

Proposal Risk: 1/10 - The gate gains the authoritative question signal, though any future overlay type will need its own check the same way.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "block delegated delivery while the child tab has a pending question". In src/harness/delegation/local-delivery.ts, deliveryTerminal already resolves the child tab by record.childLabel, so return undefined when managers.questions.pendingFor(label) is defined, or carry a needsInput flag on DeliveryTerminal and fold it into deliveryBlocked in src/harness/delegation/delivery.ts; keep it separate from busy because the question state is exactly what the busy classifier does not know. In src/harness/delegation/delivery.test.ts, add a case with a pending question on the fake tab, an empty composer and busy false, asserting no input is written until the question clears, and a case where a queued follow-up stays queued instead of being typed into the panel. The existing busy, composer-text, and caller-routed clarification cases must keep passing.


* Keep a written prompt in flight until a capture taken after its submit shows the composer empty again.

Existing Issue: The in-flight guard clears on any capture whose timestamp is at or after the write that shows an empty composer, but the screen reader can produce such a capture in the milliseconds before the harness echoes the written text, when the buffer still holds the pre-write empty composer, so the next queued prompt is taken in the same tick and typed into the same composer. Severity: 4/10

Existing Risk: 5/10 - Two prompts written back to back reach the child as one merged instruction followed by two submits, so the child acts on garbled text and the caller has acknowledgements for both.

Proposal Risk: 1/10 - Requiring a settled capture taken after the submit delay closes the stale window, at the cost of waiting for the screen to go quiet between prompts.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "keep a delivery write in flight until a post-submit capture shows an empty composer". In src/harness/delegation/delivery.ts, writeLanded accepts capture.capturedAt >= delivery.writtenAt, but the write is only half done at that instant: typeIntoHarness in src/harness/input.ts sends the text now and Enter after its private ENTER_DELAY_MS. Export that delay from src/harness/input.ts, or have typeIntoHarness return the submit instant, and require the landing capture to be at least that much newer than writtenAt and preferably marked settled, so a capture that predates the harness echo can never clear inFlight. In src/harness/delegation/delivery.test.ts, replace the fixed now() of 1000 with an advancing clock and add a case where an empty capture timestamped inside the pre-echo window leaves inFlight and the queue untouched, plus a case proving the next prompt is not written until a later empty capture arrives.


* Pin the OpenCode ordering that keeps the first delegated prompt behind the model and variant selection.

Existing Issue: The first prompt now starts only from the chain that follows selectSession, but no test tells that apart from starting at the started edge: the OpenCode launch case named for applying the model before the first prompt checks only the applied pair and the run status, and its fake terminal would silently swallow a write. Severity: 3/10

Existing Risk: 4/10 - A later refactor that starts delivery beside the selection instead of after it would run the first prompt under the wrong model or variant, a failure that is invisible on screen and hard to trace back.

Proposal Risk: 1/10 - The ordering gets a direct assertion, though it still rests on a fake session rather than the real OpenCode server.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "pin that the first OpenCode prompt waits for session selection". In src/harness/delegation/delivery.test.ts, extend the local launch helper to take a harness name and an openCodeSession provider; for the OpenCode case return a deferred OpenCodeSession that resolves only when the test allows it, with a pty.input spy on the fake Managers. Assert that nothing is written while the selection is pending, that the first prompt is written once it resolves, and that a refused selection writes nothing and settles the run failed. In src/harness/delegation/run.test.ts the existing OpenCode selection cases keep their coverage; leave them as they are.


* Verify the recorded child terminal is still the tab's terminal before a delegated write.

Existing Issue: deliveryTerminal writes to record.childProcessId but proves liveness only by checking that the tab has some non-transport terminal, so a tab whose recorded child PTY is gone while another terminal remains passes the check, and the write and its submit go nowhere while the tab's capture lets the loop mark them landed. Severity: 2/10

Existing Risk: 2/10 - If the recorded PTY is ever replaced, queued follow-ups are silently drained into the old id and the caller never learns they were not delivered.

Proposal Risk: 1/10 - The check becomes exact and nothing else about delivery changes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "verify the recorded child PTY before a delivery write". In src/harness/delegation/local-delivery.ts, deliveryTerminal returns ptyId from record.childProcessId while only checking managers.pty.terminalIdFor(label) === undefined; replace that with managers.pty.isRunningFor(ptyId, [label]), the guard src/system-shell.ts and src/launch-shell.ts already use before writing to a recorded terminal, and return undefined when it fails. Update the fake Managers in src/harness/delegation/delivery.test.ts and the OpenCode local launch fake in src/harness/delegation/run.test.ts to provide isRunningFor, add a delivery case where it reports false and assert no write happens and the queue is retained, and keep the tab-close and drain cases passing.
