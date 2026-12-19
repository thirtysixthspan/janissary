# Yusuf demo camera framing

### Starting camera and default framing

The camera opens at about waist-to-chest height, roughly sixty percent of Yusuf's standing height, and at a slight three-quarter viewing angle of about twenty-five degrees off true front with his front turned toward the viewer's right. In the default 1280 by 740 landscape view, the full figure, including the boots, staff top, and whole banner, fills roughly eighty percent of the viewport height, with the floor and contact shadow visible below the boots and margin around the figure. During a turn the default full-figure camera and framing stay fixed while the figure rotates on its turntable.

### Resize reframing

The page reframes on window resize and when its canvas or page panel resizes, using a rotation-invariant bound that encloses the whole figure, planted staff, and banner with margin for the banner ruffles and staff rock. The fit considers both the vertical and horizontal viewport extents, so landscape, portrait, and very narrow page panels such as 32 by 900 keep the boots, staff tip, and whole banner visible with margin through a full turn. Resizing preserves the starting eye height before the visitor tilts. Afterwards it preserves the selected tilt only while that tilt stays at or above the recomputed knee-height floor, and raises a lower tilt to the new minimum, so the camera stays above the floor.

### Tilt bounds and persistence

Vertical input tilts the camera around Yusuf. The tilt is limited between about knee height, enforced as a minimum eye height of half a metre, and about forty degrees above horizontal, so the camera never dips below the floor or passes over his head. The whole figure and banner stay framed with margin at every tilt. The tilt stays where the visitor leaves it, except that a resize recomputes the knee-height floor and raises a lower tilt to the new minimum; it returns to the starting height only when a fresh page opens.

### Close-up framing

The shipped model exposes named regions for the whole head, face, börk, and plume, for both hands on the staff grip together with the exposed left forearm, and for the whole banner cloth and trim from its tie to its free edge. Each close-up is framed around a rotation-invariant bound centered on its region with margin for the head override sweep and cloth or staff motion, refits on resize like the full-figure view, and keeps the region centered and inside both viewport axes with margin through a full turn at landscape, portrait, and narrow panel sizes such as 360 by 760. As the figure turns, the hand and banner close-ups move the camera target with the rotated region center while the full-figure view and the face close-up stay centered on the figure's vertical axis. The face close-up widens its bound around that axis so every allowed head angle stays in frame, and the banner close-up keeps the whole banner visible through its ruffles.
