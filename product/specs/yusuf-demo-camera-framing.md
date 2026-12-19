# Yusuf demo camera framing

### Starting camera and default framing

The camera opens at about waist-to-chest height, roughly sixty percent of Yusuf's standing height, and at a slight three-quarter viewing angle of about twenty-five degrees off true front with his front turned toward the viewer's right. In the default 1280 by 740 landscape view, the full figure, including the boots, staff top, and whole banner, fills roughly eighty percent of the viewport height, with the floor and contact shadow visible below the boots and margin around the figure. During a turn the camera and framing stay fixed while the figure rotates on its turntable.

### Resize reframing

The page reframes on window resize and when its canvas or page panel resizes, using a rotation-invariant bound that encloses the whole figure, planted staff, and banner with margin for the banner ruffles and staff rock. The fit considers both the vertical and horizontal viewport extents, so landscape, portrait, and very narrow page panels such as 32 by 900 keep the boots, staff tip, and whole banner visible with margin through a full turn. Resizing preserves the starting eye height before the visitor tilts and preserves the selected tilt afterwards, and the camera stays above the floor.

### Tilt bounds and persistence

Vertical input tilts the camera around Yusuf. The tilt is limited between about knee height, enforced as a minimum eye height of half a metre, and about forty degrees above horizontal, so the camera never dips below the floor or passes over his head. The whole figure and banner stay framed with margin at every tilt. The tilt stays where the visitor leaves it, including across resizes, and returns to the starting height only when a fresh page opens.

### Close-up framing

The shipped model exposes named regions for the whole head, face, börk, and plume, for both hands on the staff grip together with the exposed left forearm, and for the whole banner cloth and trim from its tie to its free edge. Each close-up is framed around its region's rest-pose bounds with margin for the head override sweep and cloth or staff motion, centered on the region, and refits on resize like the full-figure view. The face close-up widens its bound around the figure's vertical axis so every allowed head angle stays in frame, and the banner close-up keeps the whole banner visible through its ruffles.
