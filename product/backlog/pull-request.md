<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Pin the child-incarnation handoff test so it cannot pass when the handoff is never recorded.

Existing Issue: The new delegated-launch case compares the run record's child incarnation with the child tab's runtime incarnation, but both read as undefined when the handoff is dropped, so the assertion passes against exactly the regression it was added to catch. Severity: 3/10

Existing Risk: 4/10 - A later change that removes the child-incarnation handoff keeps the suite green while the child silently loses the ability to report progress or complete its run, and the ownership boundary widens unnoticed.

Proposal Risk: 1/10 - The assertion becomes meaningful, though it still relies on the launch path being the only place that mints a tab incarnation.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "pin the child-incarnation handoff test against a missing incarnation". In src/harness/manager.test.ts, in the "records the child tab incarnation at start and retires it when the child tab closes" case, read the child tab's incarnation into a local once and assert it is a defined string before comparing: expect(tabRuntime(childTab).incarnation).toEqual(expect.any(String)), then expect(service.get('run-1')?.childIncarnation).toBe(incarnation). Keep the existing close-tab assertions (cancelled with CHILD_TAB_CLOSED_REASON, no childIncarnation) unchanged, and leave the other delegated-launch cases untouched; no production code changes.
