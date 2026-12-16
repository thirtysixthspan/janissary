<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Make the matchlock trigger and trigger guard render outside the stock instead of inside its solid profile.

Existing Issue: The trigger-guard cord arcs across the stock profile between its back and front edges and the trigger segment sits at the stock center, so both parts lie wholly inside the stock prism and are hidden from every viewing direction. Severity: 5/10

Existing Risk: 4/10 - The finished weapon silently lacks its trigger assembly on the lock side, and the omission only becomes visible when the figure is shown from the side or turned.

Proposal Risk: 1/10 - Moving the bow outside the back edge is a coordinate-only change in one cord and one segment, and keeping the bow below the right-hand fingers avoids any clash with the grip or sleeve.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "make the matchlock trigger and trigger guard render outside the stock". In demo/janus/soldier.js, the matchlock stock is the stockShape extrude placed at [-0.202, 0, 0.255] with rotation [0, -Math.PI/2, 0], so shape x maps to world z and the stock occupies roughly z 0.226 to 0.280 including bevel at heights y 1.27 to 1.34 and x -0.241 to -0.199. Rebuild the matchlock-trigger-guard cordMesh points in the matchlock group so both ends anchor on the stock back edge (smaller z, near the existing first point at y 1.335, z 0.232) and the bow arcs toward smaller z outside that edge, ending near the back edge at the lower height, instead of crossing to the front edge at z 0.275; move the matchlock-trigger segmentMesh to protrude from the stock underside into that bow, roughly from [-0.22, 1.32, 0.235] to [-0.22, 1.29, 0.205], keeping x at the stock center -0.22 and the whole bow below the right fingers, which sit at y 1.36 and above. Keep the part names matchlock-trigger-guard and matchlock-trigger unchanged so the existing runtime name tests in scripts/demo-janus.test.mjs still pin them, and add to the headwear, sash, and weapons describe block there an assertion that reads the trigger-guard curve points from the fake TubeGeometry arguments of the named node and checks the bow apex z is smaller than the stock back-edge z at that height (about 0.226 including bevel), so the guard cannot regress inside the prism. Verify with a side screenshot of the demo that the guard and trigger render clear of the stock and below the curled fingers with no intersection.


* Seat the matchlock barrel on the stock fore-end front edge so the barrel, muzzle, bands, and ramrod render along the fore-end instead of inside it.

Existing Issue: The barrel axis at z 0.262 with radius 0.0155 ends at z 0.2775, behind the beveled fore-end front edge near z 0.280 at fore-end heights, so the barrel tube lies wholly inside the stock below the stock top and only its length above the stock renders. Severity: 4/10

Existing Risk: 4/10 - The fore-end reads as a plain wooden plank with the barrel, ramrod relation, and tang mis-seated inside it, which the first side or front framing view exposes as unfinished weapon geometry.

Proposal Risk: 2/10 - Shifting the barrel axis to the front edge moves several named parts together, so a part left behind would show as a step at the muzzle or a ramrod clipping the barrel in the verification view.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "seat the matchlock barrel on the stock fore-end front edge". In demo/janus/soldier.js matchlock group, move the matchlock-barrel cord axis from z 0.262 to the beveled stock front edge, about z 0.28 at fore-end heights, and move the parts seated on that axis with it: matchlock-muzzle and matchlock-bore positions, the three matchlock-barrel-band ring centers, and the z of the matchlock-stock-pin pair on both faces. Move matchlock-ramrod to sit just in front of the relocated barrel surface (about z 0.297 with a slight embed into the barrel) and end it at the stock top near y 1.78 instead of running beside the barrel up to y 2.0, rework matchlock-fore-end-cap so its ring encircles the stock plus the relocated barrel at y 1.735 (center z near 0.267 with a larger radiusB than the current 0.021), and lay matchlock-barrel-tang along the stock back edge at the wrist instead of centered inside the stock where only one corner emerges through the back edge. Keep all part names unchanged for the runtime tests in scripts/demo-janus.test.mjs, extend the seating test there to assert the matchlock-barrel curve points from the fake TubeGeometry arguments sit at the new axis z, and verify front and side screenshots show the barrel half-proud along the fore-end with bands and ramrod continuous and no floating or intersecting parts.


* Strengthen the weapon seating test to check the right-hand curl around the stock and the yatağan beside the left hand instead of only mesh x positions.

Existing Issue: The seating test asserts only the stock mesh position values and that the scabbard origin x is greater than the left wrist x, without referencing the right hand, the finger curl, or either seating height in y. Severity: 4/10

Existing Risk: 4/10 - A later pose or profile edit that moves the right hand off the stock or lifts the yatağan away from the left hand passes this test silently and breaks the grip the figure is posed around.

Proposal Risk: 2/10 - Binding the test to finger and wrist node positions makes deliberate pose changes update the test with the pose, which is visible in review instead of being a silent failure.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "strengthen the matchlock and yatağan seating test to check the hands". In scripts/demo-janus.test.mjs, extend the seating test in the headwear, sash, and weapons describe block, reusing runSoldierScript and collectRuntimeNodes: find the right hand finger segment nodes (names such as right-index-finger-0, whose fake mesh positions are segment midpoints) and assert that at finger heights overlapping the stock, midpoints lie on both x sides of the stock cross-section (stock x about -0.241 to -0.199) and at its front edge, so the curl wraps the stock volume rather than merely existing in the scene; then assert the yatagan-guard position x is within about 0.05 of the left-wrist x and its z is ahead of the left-palm node by less than about 0.1, replacing the single scabbard-origin x comparison. If the stock profile height range needs pinning, extend the FakeShape class in the same file to record moveTo and quadraticCurveTo points per shape instance and assert the matchlock-stock shape points span the hand heights, since the stock mesh position y is always 0 and the heights live in the shape. Keep every existing part-name assertion in the block passing unchanged.


* Move the sash back trim onto the outer surface of the middle sash wrap instead of inside its tube.

Existing Issue: The sash back trim centerline runs about 0.007 from the middle wrap centerline ellipse, far inside that wrap tube radius of 0.022, so the brass cord is wholly enclosed by the leather tube it is meant to trim. Severity: 3/10

Existing Risk: 3/10 - The back of the sash renders as plain leather with a named brass trim that never appears, and the name-only runtime test cannot catch the missing surface detail.

Proposal Risk: 1/10 - Placing the cord centerline on the wrap outer surface risks it floating off the leather if overshot, which a back screenshot immediately shows.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "move the sash back trim onto the sash wrap surface". In demo/janus/soldier.js sash group, replace the sashBackTrimPoints loop formula (ellipse radii 0.21 and 0.158 at y 1.017) with points on the middle wrap outer surface: sash-wrap-1 is a ringMesh at center [0, 1.017, 0] with radii 0.208 and 0.155 and tube radius 0.022, so generate the back arc by angle with trim centerline radii about 0.228 and 0.175 (wrap radii plus tube radius minus a small embed and the 0.0045 cord radius) at the same y 1.017, keeping the cordMesh call and the sash-wrap-back-trim name unchanged. Add an assertion in scripts/demo-janus.test.mjs that reads the sash-wrap-back-trim curve points from the fake TubeGeometry arguments and checks the backmost point z is at or beyond about -0.172, so the trim renders proud of the leather. Verify with a back screenshot that the brass cord sits on the middle wrap across the back without floating clear of the sash.
