<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Document in the published plugin declaration what `agentNamedTabs: false` now does, which differs from leaving the flag out.

Existing Issue: The pull request gives `agentNamedTabs: false` a meaning of its own, where an unnamed launch takes its label from the prefix alone, while an omitted flag still draws labels from the agent-name pool first, but the field's comment in the published `TabPluginDeclaration` still describes only `true` and implies that leaving the flag out names tabs from the prefix. Severity: 3/10

Existing Risk: 3/10 - A plugin author reading the published API omits the flag expecting `<prefix>`, `<prefix>-2` labels, or sets `false` thinking it is the same as omitting it, and ships tabs whose labels come from the agent-name pool or not, against intent, with nothing in the type or its comment saying the three states differ.

Proposal Risk: 1/10 - The comment states the three-way rule, but the rule stays three-valued in code, so a later change to `launchLabelCandidates` or the title naming in `src/plugins/context.ts` can still drift from it unless both are edited together.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2659 "document what agentNamedTabs false does in the published plugin declaration". Rewrite the comment above `agentNamedTabs?: boolean` in `TabPluginDeclaration` in `src/plugins/api.ts` so it states each case: `true`, where an unnamed tab takes a free agent-pool name as both label and title, falling back to the prefix; omitted, where an unnamed tab's label still comes from the pool first and then `tabLabelPrefix`; and `false`, where an unnamed tab's label comes from `tabLabelPrefix` alone (`<prefix>`, `<prefix>-2`, …) on local, joined and addressed remote launches and never from the pool. Confirm each case against `launchLabelCandidates` in `src/plugins/launch-tab-label.ts` and the `declaration.agentNamedTabs === true` naming argument in `src/plugins/context.ts` before writing it, and name `launchLabelCandidates` as the label rule's one home. This is a comment-only change with no behavior change. These tests must keep passing: `names the tab from the prefix alone, skipping the agent-name pool, for agentNamedTabs: false` and `names the tab from the prefix once every pool name is held` in `src/plugins/launch-tab.test.ts`, and the two `agentNamedTabs: false` label tests in `src/plugins/launch-tab-remote.test.ts`. If `src/plugins/documentation.test.ts` or the `product/specs/tab-plugins.md` agent-named paragraph restates this field's meaning, keep it consistent.


* Bring the serve help page's Detach note in line with the refusal of a session that only web server tabs hold.

Existing Issue: The last note in `help/serve.md` says Detach stops a remote web server and closes its tab. It never mentions the case the Detach repair added: Detach of a session held only by server tabs is refused with a notice, and the servers keep running. `product/specs/serve-web.md` § Detach and Attach and `src/sessions/actions.ts` now both state that case. Severity: 2/10

Existing Risk: 3/10 - A user who closed the launching shell trusts the in-app help, presses Detach on a server tab and walks away expecting the server on all interfaces to be stopped, when Detach refused and the server is still serving.

Proposal Risk: 1/10 - The help states the refusal and how to end such servers, so the remaining risk is only that the help and spec drift again on a later Detach change.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2659 "state in the serve help page that Detach is refused when only web server tabs hold the session". Extend the **Detach** note at the end of `help/serve.md` with one sentence matching `product/specs/serve-web.md` § Detach and Attach. The sentence says that when only web server tabs hold the session, because the shell that launched them has closed, Detach is refused with a notice and the servers keep running until their tabs are closed. It can also say Detach works from a server tab's own row as from the shell's. Keep the wording user-facing and free of code identifiers. The refusal text comes from `detach` in `src/sessions/actions.ts` and is pinned by `runSessionAction detach › refuses with a reason and closes nothing when only server tabs hold the session` in `src/sessions/actions.test.ts`; no code or test changes. Check by reading the help page against the spec section.
