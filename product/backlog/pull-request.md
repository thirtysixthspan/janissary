<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Bring the serve help page's Detach note in line with the refusal of a session that only web server tabs hold.

Existing Issue: The last note in `help/serve.md` says Detach stops a remote web server and closes its tab. It never mentions the case the Detach repair added: Detach of a session held only by server tabs is refused with a notice, and the servers keep running. `product/specs/serve-web.md` § Detach and Attach and `src/sessions/actions.ts` now both state that case. Severity: 2/10

Existing Risk: 3/10 - A user who closed the launching shell trusts the in-app help, presses Detach on a server tab and walks away expecting the server on all interfaces to be stopped, when Detach refused and the server is still serving.

Proposal Risk: 1/10 - The help states the refusal and how to end such servers, so the remaining risk is only that the help and spec drift again on a later Detach change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2659 "state in the serve help page that Detach is refused when only web server tabs hold the session". Extend the **Detach** note at the end of `help/serve.md` with one sentence matching `product/specs/serve-web.md` § Detach and Attach. The sentence says that when only web server tabs hold the session, because the shell that launched them has closed, Detach is refused with a notice and the servers keep running until their tabs are closed. It can also say Detach works from a server tab's own row as from the shell's. Keep the wording user-facing and free of code identifiers. The refusal text comes from `detach` in `src/sessions/actions.ts` and is pinned by `runSessionAction detach › refuses with a reason and closes nothing when only server tabs hold the session` in `src/sessions/actions.test.ts`; no code or test changes. Check by reading the help page against the spec section.
