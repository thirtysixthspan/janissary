<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Pin what a later eligible signal does after a usage limit latches, in classifier and walker tests.

Existing Issue: The classifier branch that advances on a sign-in or startup-refusal signal arriving after a usage limit latched, and the walker's choice of that later signal's error for the advanced attempt, have no colocated test while every other latched outcome is pinned. Severity: 2/10

Existing Risk: 3/10 - The delegated wiring built on this walker in later work can silently change the ledger outcome for a sign-in or startup refusal that follows a latched limit, and no test would fail when it does.

Proposal Risk: 1/10 - The advance and its error precedence become pinned behaviour, leaving only the chance that the pinned choice is later revisited deliberately as a design decision rather than by accident.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2550 "pin latched-limit advance on later sign-in and startup-refusal signals". In src/harness/delegation/role-walk-classify.test.ts, add latched-limit cases asserting sign-in and startup-refusal classify as advance alongside the existing exit and failure cases. In src/harness/delegation/role-walk.test.ts, add walker cases that latch a usage limit, then report a sign-in signal and separately a startup-refusal signal, asserting the advance outcome, that the advanced attempt records the later signal's error rather than the latched limit error, and that the next attempt is appended running, including the exhausted outcome with the later error when the latched attempt is the last entry. Keep the existing latched-exit and latched-failure cases that pin the opposite error precedence untouched, and change no production code unless a new test exposes the walker disagreeing with the classifier branch it consumes, in which case align the walker's error choice to that branch and name the change in the commit body.
