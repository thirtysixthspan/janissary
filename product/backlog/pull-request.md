<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the tab-plugins spec and the serve activation comment, which still say a web server tab is closed on Detach because it declares no `reattach`, when Detach now decides by the shared `restoredOnAttach` rule.

Existing Issue: The repair that shared the restorable-plugin rule deliberately made Detach's early close read `restoredOnAttach` from `src/sessions/restore-tabs.ts` rather than whether a plugin declares `reattach`, and aligned `product/specs/remote-server.md`, but `product/specs/tab-plugins.md` § Bundled serve plugin still says "It declares no `reattach`, so a remote server tab is closed before a Detach parks its session", and the comment in `src/plugins/serve/activate.ts` says the same. Severity: 2/10

Existing Risk: 3/10 - A maintainer who gives the serve plugin a `reattach` on the strength of that sentence expects Detach to spare its tabs, but Detach still closes them and kills their far-side servers until `restoredOnAttach` is also widened, which nothing in the spec points them to.

Proposal Risk: 1/10 - The spec and the comment name the rule the code reads; if they drifted again, the `runSessionAction detach` tests in `src/sessions/actions.test.ts` still pin the behavior.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2659 "align the tab-plugins spec and the serve activation comment with the restoredOnAttach rule Detach reads". In `product/specs/tab-plugins.md` § Bundled serve plugin, replace "It declares no `reattach`, so a remote server tab is closed before a Detach parks its session and is not restored on Attach" with a sentence saying Attach does not bring a server tab back, so Detach closes a remote server tab before it parks the session, following the wording of the paragraph this pull request added to `product/specs/remote-server.md` § Lifecycle and cleanup ("A plugin tab whose terminal Attach cannot bring back is the exception…"). In `src/plugins/serve/activate.ts`, reword the header comment's "No `reattach`: a server is not brought back on Attach, and Detach stops it" so it says the plugin has no `reattach` and that Detach stops its servers because `restoredOnAttach` in `src/sessions/restore-tabs.ts` does not name it. No behavior changes; `src/sessions/actions.test.ts` `runSessionAction detach` and `src/plugins/serve/activate.test.ts` must keep passing untouched.
