<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Refuse a role launch whose resolved snapshot has no entries instead of crashing after the run record is published.

Existing Issue: createRoleWalk dereferences the first snapshot entry without an empty check and admission accepts a resolver snapshot with no entries, so an empty snapshot makes launch throw an opaque TypeError after the record is published and before its deadline is armed. Severity: 3/10

Existing Risk: 3/10 - A resolver that returns a catalog-filtered role with no entries makes the launch fail with an exception instead of a refusal and leaves a provisioning record that has no deadline or receipt until its caller session is discarded.

Proposal Risk: 1/10 - The empty snapshot is refused before any record exists and the walker rejects it clearly if reached directly, leaving only the ordinary risk of a resolver returning entries that are malformed in other ways.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2550 "refuse a role snapshot with no entries before publishing the run". In src/harness/delegation/admission.ts, after the role resolver returns its snapshot, refuse a snapshot whose entries list is empty with the same invalid-request refusal shape the other admission checks return, so no run record, retry entry, or child start is created. In src/harness/delegation/role-walk.ts, guard createRoleWalk against an empty entries list with the same clear error message the existing snapshot-entry guard in src/harness/delegation/local-service.ts uses, so direct callers never see a TypeError from reading the first entry. Add regression tests: a run-service test whose stub resolver returns an empty-entries snapshot asserting the refusal and that no record or start follows, plus a createRoleWalk empty-entries test in src/harness/delegation/role-walk.test.ts, both building on the admission and launch tests in src/harness/delegation/run.test.ts. The existing resolveRoleForLaunch refusal for a role with no models in src/commands/roles.ts and the current role-run projection test in src/harness/delegation/run.test.ts must keep passing unchanged.


* Document the role-run attempt fields in the snapshot specs that enumerate the delegated-run shape.

Existing Issue: The delegated status and run-resource snapshot enumerations in the specs list every field except the attempts and servedBy fields this commit adds for role runs, so the specified snapshot shape no longer matches the shape the projection serves. Severity: 3/10

Existing Risk: 3/10 - A reader building a snapshot consumer or the later walk wiring from the specs' exhaustive-looking field lists will miss fields that role-run snapshots actually carry and may treat their presence as unspecified behaviour to work around.

Proposal Risk: 1/10 - The specs gain the fields and their omission rule without changing any served shape, leaving only the risk that servedBy stays absent in production until later wiring copies it onto the record, which the wording must state as 'when present' rather than promise timing.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2550 "document attempts and servedBy in the delegated-run snapshot specs". In product/specs/mcp-server.md, extend the status snapshot enumeration to include attempts on role runs and servedBy when the record carries it, with explicit runs carrying neither and both fields omitted rather than null or empty when absent. In product/specs/harness.md, make the matching addition to the delegated run resource snapshot enumeration, and check the delegated run records paragraph there for any exhaustive field claim that needs the same correction. Describe attempts as each attempt's stored harness, model, effort when stored, outcome, and error when recorded, matching the projection in src/harness/delegation/run-status.ts and the ledger in src/harness/delegation/role-walk.ts. Make no code change: the projection test in src/harness/delegation/run.test.ts already pins the served shape and must keep passing untouched.


* Pin what a later eligible signal does after a usage limit latches, in classifier and walker tests.

Existing Issue: The classifier branch that advances on a sign-in or startup-refusal signal arriving after a usage limit latched, and the walker's choice of that later signal's error for the advanced attempt, have no colocated test while every other latched outcome is pinned. Severity: 2/10

Existing Risk: 3/10 - The delegated wiring built on this walker in later work can silently change the ledger outcome for a sign-in or startup refusal that follows a latched limit, and no test would fail when it does.

Proposal Risk: 1/10 - The advance and its error precedence become pinned behaviour, leaving only the chance that the pinned choice is later revisited deliberately as a design decision rather than by accident.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2550 "pin latched-limit advance on later sign-in and startup-refusal signals". In src/harness/delegation/role-walk-classify.test.ts, add latched-limit cases asserting sign-in and startup-refusal classify as advance alongside the existing exit and failure cases. In src/harness/delegation/role-walk.test.ts, add walker cases that latch a usage limit, then report a sign-in signal and separately a startup-refusal signal, asserting the advance outcome, that the advanced attempt records the later signal's error rather than the latched limit error, and that the next attempt is appended running, including the exhausted outcome with the later error when the latched attempt is the last entry. Keep the existing latched-exit and latched-failure cases that pin the opposite error precedence untouched, and change no production code unless a new test exposes the walker disagreeing with the classifier branch it consumes, in which case align the walker's error choice to that branch and name the change in the commit body.
