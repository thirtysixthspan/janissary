<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the Reference set spec's claim that every image in the set is at most 1024 pixels per side and 1 MB, which the set's three Yusuf views contradict at 1254x1254 and over 1 MB.

Existing Issue: `product/specs/janus-demo.md` ends its Reference set section with a sentence stating that every image committed to the set stays within 1024 pixels in each dimension and 1 MB, while the same section says the three supplied Yusuf views belong to the set in every mode and those files are 1254x1254 PNGs of 1,061,946 to 1,156,896 bytes, so the spec's only statement of the reference-image limits describes a set that does not exist. Severity: 3/10

Existing Risk: 3/10 - A later author treats the spec as authority, adds a 1024-pixel or 1 MB check for the Yusuf views that fails today, or downscales the supplied images to satisfy the sentence and breaks the "referenced where they live and never copied" contract, so the contradiction costs a round of investigation either way.

Proposal Risk: 1/10 - The edit is one sentence in one spec file and leaves the test, manifest, and images untouched; the residual risk is that the rewording still fails to say who enforces the limits, which naming the committed generated views and close-ups and the test's two loops closes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "state the reference-image size limits for committed generated views and close-ups, not the referenced Yusuf views". In product/specs/janus-demo.md, rewrite the final sentence of the Reference set section so the 1024-pixel-per-dimension and 1 MB limits are stated for the generated views and material close-ups committed under demo/janus/reference/, and say that the three Yusuf views are referenced at their source resolution (1254x1254, over 1 MB) and are not subject to those limits. Keep the sentence consistent with scripts/demo-janus.test.mjs's `keeps every committed image within the size limits`, whose two loops cover only GENERATED_VIEWS and manifest.closeups, and change neither the test nor the manifest. Verify by reading the section against demo/janus/reference/manifest.json and the two loops, and confirm the sentence makes no claim about the Yusuf files that `file agent-images/yusuf/*-generated.png` and `ls -l agent-images/yusuf` disprove.
