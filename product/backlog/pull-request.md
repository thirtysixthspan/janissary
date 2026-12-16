<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Expose the soldier canvas with an explicit image role so its accessible name actually reaches assistive technology.

Existing Issue: `demo/janus/index.html` gives the canvas `aria-label="Rotating 3D rendering of a Janissary soldier"` but no `role`, and `<canvas>` has no implicit ARIA role, so it computes to `generic`, which does not support naming and leaves the promised accessible name unexposed in the accessibility tree. Severity: 3/10

Existing Risk: 3/10 - Screen-reader users meet an unnamed generic element instead of the described figure, and the plan's "exposed with role and accessible name" promise is silently unmet even though the label string is present in the markup.

Proposal Risk: 1/10 - Adding `role="img"` is one attribute with no effect on rendering, sizing, or rotation; the only risk is choosing a role that misdescribes the content, which `img` does not for a rendered figure.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "give the soldier canvas an explicit image role so its accessible name is exposed". In `demo/janus/index.html`, add `role="img"` to the `#janus-canvas` element beside its existing `aria-label`, because `<canvas>` has no implicit role and a role-less element computes to `generic`, which does not support an accessible name. Extend the existing accessible-name assertion in `scripts/demo-janus.test.mjs` (the test that checks `<title>Janissary</title>` and the canvas aria-label) to also require the canvas tag to carry `role="img"`, so the exposure cannot regress. Do not change `demo/janus/soldier.js`: rendering, sizing, status handling, and rotation stay exactly as they are, and the whole existing demo suite must keep passing untouched.
