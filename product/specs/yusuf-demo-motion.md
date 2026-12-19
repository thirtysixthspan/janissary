# Yusuf demo motion

### Turntable rotation

Only Yusuf, with his staff and banner, rotates about a vertical axis through his model origin. One full turn takes twenty seconds at eighteen degrees per second, with the front turning toward the viewer's right first. The floor, contact shadow, backdrop, and lights stay fixed. In the default full-figure view, the camera stays fixed until the visitor tilts it or the viewport resizes; a close-up capture instead follows its named region as the figure turns. The automatic turn continues while the page runs unless the visitor takes over or a capture view suppresses it.

### Resting idle

While turning, Yusuf performs a subtle resting idle in place. His feet, legs, pelvis, kaftan skirt, sash, and axe stay still, and the staff's foot stays planted. Breathing cycles every four seconds as the chest expands and the shoulders and head rise slightly on the inhale while the hands stay on the staff. Once every twenty seconds the head turns toward his own left, holds, returns to centre, turns toward his own right, holds, and returns, with each turn easing in and out over about one and a half seconds and the eyes leading the head by about a fifteenth of a second while the headdress clears the staff. Twice every twenty seconds the arms rock the staff about half a degree forward and back in Yusuf's own direction about its planted foot, with both hands locked to their grip and the staff staying nearly upright. At no point does a gap or intersection open at the neck, collar, shoulders, sleeves, hands, or hand-to-staff contacts.

### Banner ruffling

The banner keeps the draped position, fold pattern, and shape the views show at every moment, and its tied edge stays tied to the staff. Light ripples travel through the existing folds and shift the silk sheen slightly, strongest toward the free edges and fading to nothing at the staff tie. The gold trim follows the cloth edge without stretching, shading stays smooth, and the moving shadow follows the cloth. The wind moves in Yusuf's own frame, so the banner looks the same relative to him from every side and its mirrored rear motif reads from behind. The banner never lifts, swings, streams out, flaps, or touches the figure or the floor, and it stays inside the framing margin.

### Exact twenty-second loop

The idle and banner ruffling repeat exactly every twenty seconds, the same period as the turntable, with no random variation between turns. At elapsed time zero the figure is in the rest pose matching the views, with the head forward and the banner at its rest shape, and the end of the clip matches the start so the loop has no visible jump. The model carries a single twenty-second skeletal clip named `Yusuf_Idle`, authored at thirty frames per second over frames zero to six hundred with linear interpolation.

### Foreground timing, hidden time, and capture holding

The turn, idle, and banner follow foreground elapsed time at any frame rate rather than counting frames. Hiding the tab excludes hidden time, and returning resumes from the visible phase without a jump. Drawing-context loss suspends the clock, and the first restored frame ignores the gap. Capture views hold a requested animation phase and suppress the automatic turn for the life of the page while the breathing, glances, and banner can still be evaluated at that phase. Pausing, resuming, or setting an exact turn angle never resets or shifts the idle and banner phase. Visitor takeover pauses and resumes the automatic turn through the controls contract, and the idle and banner never pause for it.
