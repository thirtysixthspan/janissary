# Exclude a contact pair's own meshes from its neighbour set

**Complexity: 2/10** — ~8 added lines, 1 production file, 4 requirements, 3 test scenarios (p=4.02)

## Goal

The `['sashKnots', 'sash']` contact pair darkens each sash knot by its own surface. The `sash` neighbour matcher `/^sash(Wrap|Knot|Bind|Tail)/` matches the very knot meshes the pair receives on, so every knot vertex finds one of its own triangles at distance zero and `bakeFigureOcclusion` writes the full 35% contact darkening across the whole knot. The knots read uniformly darker than the sash they sit on and the real contact gradient can never appear. Exclude a contact pair's own meshes from its neighbour set so a knot darkens only against the sash it sits on, not against itself.

## Requirements

1. In `bakeFigureOcclusion`, a contact pair's neighbour list excludes every mesh that is also in that pair's receiver list, so no receiver vertex is ever tested against a triangle from a receiver mesh. (Feature text: "Exclude a contact pair's own meshes from its neighbour set".)
2. The exclusion is a pure helper at the file's top level, so a test exercises the exact production rule rather than a copy.
3. The `['sashKnots', 'sash']` pair keeps real contact: after the exclusion its neighbour set still holds the sash wrap and tail meshes, so knot-to-wrap contact darkening stays. (Entry: "Removing the self term only drops darkening that was never intended; knot-to-wrap contact stays.")
4. The sash knots are no longer uniformly at maximum darkening: on the built figure at least one knot vertex has a baked colour above `1 - OCCLUSION_LIMIT`, so the self term cannot return. (Feature text: "so the sash knots stop receiving maximum self-occlusion".)
5. `CONTACT_ZONES` keeps its exact content and order, and every existing figure, material-finishing, and render-harness test keeps passing.

## Design decisions

- Filter the neighbour list by mesh identity inside the `CONTACT_ZONES` loop instead of narrowing the `sash` pattern to `Wrap|Bind|Tail`. `sash` is also the receiver of `['sash', 'kaftan']`, so narrowing its pattern would silently drop knot-to-kaftan contact; the identity filter removes only the overlap between a pair's two roles and protects every pair, not just this one.
- Put the filter in a pure `contactNeighbours(receiverMeshes, neighbourMeshes)` helper beside `CONTACT_ZONES`, following the file's existing pure-helper section and the precedent that moved `partMeshPattern`/`meshesForPart` there so tests read the production rule from the vm context.
- Exclude at the pair level, not only the exact receiver being baked. The triangle soup is built once and shared by all receivers of a pair, so the pair's own meshes are removed from it as a whole; the wraps and tails remain as neighbours, which is the contact the entry says must stay.
- Keep the existing empty-set guard after the filter, so a pair whose neighbour set is entirely its own meshes still skips instead of building an empty grid.

## Preserved behavior

1. `CONTACT_ZONES` keeps its exact content and order, with `staff` only ever a neighbour; pinned by 'bakes every contact pair with the staff only as a neighbour'.
2. Every vertex-coloured figure mesh still gets a colour attribute and the banner still stays out; pinned by 'binds the occlusion attribute to every vertex-coloured mesh and leaves the banner out'.
3. The figure still builds and renders through the harness; pinned by 'builds the figure and studio through the render harness'.

## Assumptions

1. `demo/janus/soldier.js:920` - `return /^sash(Wrap|Knot|Bind|Tail)/;` matches the knot meshes, and `demo/janus/soldier.js:926` - `return /^sashKnot/;` is the receiver pattern for the same pair.
2. `demo/janus/soldier.js:3283` - `for (let neighbour of neighbours)` flattens every neighbour into one triangle soup shared by all receivers of the pair.
3. `demo/janus/soldier.js:3299` - `var distance = nearestTriangleDistance(point, grid, triangles, stamps, stamp);` returns zero for a vertex that lies on its own triangles, and `demo/janus/soldier.js:3302` - `combinedDarkening(0, 1, distance * 100)` then reaches the 35% cap.
4. `demo/janus/soldier.js:883` - `if (distanceCm >= CONTACT_FADE_CM) return 0;` means only triangles within 2 cm darken, so a knot vertex away from the wraps carries no contact darkening once the self triangles are gone.
5. `demo/janus/soldier.js:3736` - `bakeFigureOcclusion(THREE, root);` runs once at assembly, so the built figure's colour attribute reflects the bake.
6. `scripts/demo-janus.test.mjs:1591` - `const { CONTACT_ZONES, meshesForPart } = harness.context;` shows the test reads the production matcher from the same context that built the figure.
7. `scripts/demo-janus.test.mjs:1646` - `describe('demo/janus finished figure'` keeps one `harness` built in `beforeAll`, so a baked-colour assertion can reuse it.

## Existing functionality

1. `demo/janus/soldier.js:964` - `function meshesForPart(root, part)` already resolves a zone name to mesh objects; the helper compares those objects.
2. `demo/janus/soldier.js:3051` - `function whiteColourAttribute(THREE, geometry)` starts every vertex-colour mesh white, so a knot vertex's colour channel equals its occlusion factor.
3. `scripts/demo-janus.test.mjs:1589` - 'bakes every contact pair with the staff only as a neighbour' already builds the figure and reads the contact table; the new assertions follow its setup.

## Implementation steps

1. In `scripts/demo-janus.test.mjs`, add 'keeps a contact pair from shading a part with its own meshes' to `describe('demo/janus finished figure')` using the shared harness: read `CONTACT_ZONES`, `meshesForPart`, `contactNeighbours`, and `OCCLUSION_LIMIT` from `harness.context`; for the `['sashKnots', 'sash']` pair assert the effective neighbour list is disjoint from the knot meshes and still holds `sashWrap-*` and `sashTail-*` meshes; for the `sashKnots` meshes assert the maximum baked colour channel is greater than `1 - OCCLUSION_LIMIT` and the minimum is below 1. Run `$janissary/scripts/run.mjs check-diff` and confirm it fails only on this new test.
2. In `demo/janus/soldier.js`, add `contactNeighbours(receiverMeshes, neighbourMeshes)` to the top-level pure-helper section beside `CONTACT_ZONES`, returning the neighbour meshes that are not in the receiver set. In `bakeFigureOcclusion` replace `var neighbours = meshesForPart(root, pair[1]);` with `var neighbours = contactNeighbours(receivers, meshesForPart(root, pair[1]));`, leaving the empty-set guard, the triangle soup, the grid, and the stamp loop untouched. Run `$janissary/scripts/run.mjs check-diff` and keep it green.

## Tests

`scripts/demo-janus.test.mjs`, new 'keeps a contact pair from shading a part with its own meshes' in `describe('demo/janus finished figure')`:

- For the `['sashKnots', 'sash']` pair, `contactNeighbours(meshesForPart(figure, 'sashKnots'), meshesForPart(figure, 'sash'))` contains no knot mesh and still contains a `sashWrap-*` and a `sashTail-*` mesh (requirements 1, 2, and 3). Regression: before the filter the knot meshes are their own neighbours.
- For every `sashKnots` mesh, the maximum `color` channel value is greater than `1 - OCCLUSION_LIMIT` and the minimum is below 1 (requirement 4). Regression: before the filter every knot vertex sits at the cap because its own triangles are at distance zero, so the maximum is the cap colour and no vertex is below it.

## Out of scope

- The other recorded pull-request entries: invisible cloth lining, the unused stubble zone, duplicate cuff mesh names, and the inline height-to-normal copy.
- Changing `CONTACT_ZONES` content or order, the contact distances, or the occlusion cap.
- Editing `documentation/user-documentation/` or `documentation/developer-documentation/`.

## Verification

`$janissary/scripts/run.mjs check-diff` passes after the filter, and the same new test fails on both the structural and the colour assertions before it. Reading the final test shows it walks the production `CONTACT_ZONES`, `meshesForPart`, and `contactNeighbours` against the figure the demo actually built, so a future pair that overlaps itself fails a test instead of shading a part with its own surface.

