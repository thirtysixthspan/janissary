<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Refuse a projected child frame whose process id is already registered to another tab.

Existing Issue: `RemoteChildTabs.created` passes the far-supplied `frame.id` as the projected tab's recorded PTY id, and `registerRemotePty` attaches and stores it with no check that the id is already live, so a `child-created` frame or inventory entry naming the caller's own process id replaces the caller tab's listener and PTY entry. Severity: 3/10

Existing Risk: 3/10 - A misbehaving or buggy far host can hijack a near-side tab's PTY registration through a new frame type, and closing the bogus child then kills the caller's own process.

Proposal Risk: 1/10 - The near side refuses colliding ids; a far host can still project children of its own, which is the intended surface.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "refuse projected child ids that collide with a live PTY". In `src/remote/child-tabs.ts` `created`, before `managers.remote.attach` and `managers.harness.attachRemote`, refuse a frame whose `id` the near-side PTY manager (`src/pseudoterminal-manager.ts`) already has registered to a different tab, leaving existing tabs untouched. Add an `src/remote/attach.test.ts` case where a `child-created` frame reuses the caller's process id and assert no tab is created and the caller's PTY listener is unchanged. Existing projection, replay, and attach-inventory tests must keep passing.
