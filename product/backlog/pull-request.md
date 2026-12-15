<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Update the stale harness spec for the prefixed labels the nested strip now shows for parent and child entries.

Existing Issue: The harness spec's nested-strip paragraph says each entry shows the tab's display alias or ordinary label, while the strip now shows a `parent:` or `child:` prefix joined to that name, truncates the whole prefixed string to the configured tab-name limit for the visible label, and uses the full prefixed string for the title and accessible name. Severity: 3/10

Existing Risk: 4/10 - A later change that trusts the spec as the source of truth can restore the unprefixed visible name or write contradictory tests, reworking a label behavior the shipped tests pin.

Proposal Risk: 1/10 - Only spec prose changes, so no runtime path moves; the residual risk is a wording slip in the paragraph that no test executes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2596 "update the harness spec for prefixed nested-strip parent and child labels". In product/specs/harness.md, revise the nested-strip paragraph that begins "Inside a displayed harness body" to state that the parent entry's name is `parent:` joined directly to its display alias or ordinary label and each child entry's is `child:` joined directly, that the whole prefixed string is shortened with the configured tab-name limit for the visible label (cutting into the prefix itself when the limit is shorter than the prefix), that the tooltip and accessible name carry the full untruncated prefixed string, that a child's close control keeps its `Close <display name>` name without the prefix, and that routing still uses the ordinary label. Make no code change in web/src/harness/nested-strip-entries.ts, web/src/harness/NestedHarnessStrip.tsx, or web/src/MountedViewLayers.tsx; the existing tests in web/src/harness/nested-strip-entries.test.ts, web/src/harness/NestedHarnessStrip.test.tsx, and the nested-strip tests in web/src/App.test.tsx already pin that behavior and must keep passing untouched, with the App test at the five-character limit as the regression case for a prefix cut in half.
