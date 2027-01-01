<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No case checks that a non-claiming terminal in the labelled body is passed over on the way from the collapsed bar to the next section stop.
Severity: 4/10, Risk: 3/10
This misses *Rejects a wrong implementation*. `routeCollapsedBarToTerminal` in `web/src/useSectionNav.ts` focuses a body terminal textarea only when that textarea sits inside a claiming element, which is what scopes the route to shell tabs; a harness tab's labelled body holds an xterm textarea outside any claiming element. The shell case in `web/src/plugins/shell/ShellTab.test.tsx` pins the claiming side, and the new cases in `web/src/useSectionNav.question.test.tsx` have no labelled body with a terminal at all, so dropping the claims filter and taking the first xterm textarea passes every new case.
On a harness tab with a sidebar present, Shift+Tab from the collapsed bar would then jump straight to that tab's terminal and skip the sidebar stop, instead of falling through to the ordinary stop list where the bar is followed by the next section.
