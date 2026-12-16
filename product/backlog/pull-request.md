<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Move the sash back trim onto the outer surface of the middle sash wrap instead of inside its tube.

Existing Issue: The sash back trim centerline runs about 0.007 from the middle wrap centerline ellipse, far inside that wrap tube radius of 0.022, so the brass cord is wholly enclosed by the leather tube it is meant to trim. Severity: 3/10

Existing Risk: 3/10 - The back of the sash renders as plain leather with a named brass trim that never appears, and the name-only runtime test cannot catch the missing surface detail.

Proposal Risk: 1/10 - Placing the cord centerline on the wrap outer surface risks it floating off the leather if overshot, which a back screenshot immediately shows.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2645 "move the sash back trim onto the sash wrap surface". In demo/janus/soldier.js sash group, replace the sashBackTrimPoints loop formula (ellipse radii 0.21 and 0.158 at y 1.017) with points on the middle wrap outer surface: sash-wrap-1 is a ringMesh at center [0, 1.017, 0] with radii 0.208 and 0.155 and tube radius 0.022, so generate the back arc by angle with trim centerline radii about 0.228 and 0.175 (wrap radii plus tube radius minus a small embed and the 0.0045 cord radius) at the same y 1.017, keeping the cordMesh call and the sash-wrap-back-trim name unchanged. Add an assertion in scripts/demo-janus.test.mjs that reads the sash-wrap-back-trim curve points from the fake TubeGeometry arguments and checks the backmost point z is at or beyond about -0.172, so the trim renders proud of the leather. Verify with a back screenshot that the brass cord sits on the middle wrap across the back without floating clear of the sash.
