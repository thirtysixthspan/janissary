<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make the hair-card alpha mask carry its strand taper in the green channel Three.js samples.

Existing Issue: `hairMask` paints white strokes whose only gradient is the stroke alpha, while `alphaMap` is sampled from the texture's green channel, so every painted pixel arrives fully opaque and each card renders as a hard-edged binary cutout. Severity: 2/10

Existing Risk: 2/10 - the mustache, beard, and eyebrow fringes read as stamped cards instead of soft hair, and `alphaToCoverage` cannot smooth an edge whose alpha is always one.

Proposal Risk: 1/10 - only how the mask canvas is painted changes, and a test capturing the written fill styles catches a mistake before it reaches the scene.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2647 "encode the hair-card mask taper in the sampled channel". In demo/janus/soldier.js, `hairMask` inside `fringeCardFactory` draws each stroke as `rgba(255, 255, 255, alpha)`; paint an opaque gray instead - `var value = Math.round(alpha * 255); context.fillStyle = 'rgb(' + value + ',' + value + ',' + value + ')';` - so the green channel equals the computed taper and MeshStandardMaterial's `alphaMap` produces a soft fringe; keep the `alpha <= 0.02` break, the two-pixel root width, the `ClampToEdgeWrapping`, and the card material's `alphaTest`, `alphaToCoverage`, `transparent`, and `DoubleSide` settings, and confirm the taper above `alphaTest` still reads soft. In scripts/demo-janus.test.mjs, let the fake 2d context in `createRenderHarness` record every `fillStyle` written, and add a case to the "demo/janus head, hands, and grooming" block that builds the figure through the harness and asserts every recorded style is an opaque gray with equal channels, proving the sampled channel carries the taper rather than a constant 255. Existing head, hand, and card tests must keep passing.
