# Yusuf demo visitor controls

### Pointer turning and tilting

A primary pointer drag on the canvas turns Yusuf horizontally and tilts the camera vertically for mouse, touch, and pen input. Horizontal movement turns the figure at half a degree per CSS pixel, with a rightward drag turning his front toward the viewer's right. Vertical movement tilts the camera at two tenths of a degree per CSS pixel, with a downward drag raising the camera to look down and an upward drag lowering it. Only one pointer drives a drag at a time, other pointers are ignored, and a pointer press counts as an active drag from the moment it goes down, before any movement. The pointer shows a grab cursor over the canvas, changes to grabbing during a drag, and touch or pen drags do not scroll or zoom the page.

### Pointer drag without pointer capture

When a visitor starts a primary pointer drag and the page cannot capture that pointer, the drag still starts, the grabbing cursor appears, and the automatic turntable pauses through the same takeover path. Pointer movement anywhere in the page, including outside the canvas, continues to turn and tilt the view for the active pointer using the normal drag sensitivity. Releasing or cancelling the pointer outside the canvas ends the drag, clears the grabbing cursor, and ends the takeover once so the automatic turn resumes through its normal wait and ease path. Temporary drag tracking is removed when the drag ends, when input is cancelled by a blur, a hidden visibility change, or a disabled input gate, and when the controls are disposed, so no stale tracking remains.

### Captured pointer and keyboard behavior

When pointer capture succeeds, dragging uses the existing captured pointer path: movement and release are handled as before, capture is released only when it was actually acquired, and no temporary drag tracking beyond that path is added. Lost capture still ends the drag without releasing capture again.

The plain arrow keys work whenever the page has focus, without first clicking or tabbing to the canvas. Holding left or right turns the figure at ninety degrees per second, and a single press turns at least four degrees. Holding up or down tilts the camera at forty-five degrees per second, and a single press tilts at least two degrees. A press still applies its minimum step when released before the next frame, while held movement follows foreground elapsed time so the pace stays honest at low frame rates. Modified arrows with Ctrl, Meta, Alt, or Shift are ignored, repeated keydown events do not add movement, no other key is captured or prevented, and focus never moves. Cancellation by blur, a hidden tab, or a disabled input gate ends a press without adding a step, and repeated keys do not resume motion until a fresh keydown.

### Takeover, resume, and input gate

Any active drag or held arrow key pauses the automatic turntable immediately. About three seconds of foreground time after the last active input ends, the automatic turn eases from zero back to its usual eighteenth of a turn per second over about one and a half seconds on a smooth monotonic ramp from wherever the visitor left the figure, without snapping back or resetting the breathing, glances, or banner phase. A fresh input during the wait cancels the pending resume, and hidden time does not advance the wait. The breathing, glances, and banner ruffling carry on throughout.

Input does nothing while the status slot shows loading or a failure message or after drawing-context loss. When the input gate disables, active drags and held keys are cancelled, pointer capture is released, the grabbing cursor clears, and automatic turning stays paused. Once a restored draw re-enables input, automatic turning resumes through the same wait and ease path from the current angle. A valid capture view keeps automatic turning suppressed for the lifetime of the page while visitor drag and arrow input still turn and tilt the captured view; the bare page and invalid capture URLs use normal resume behavior. There are no buttons, on-screen controls, zoom, or pan, and the canvas accessible name and description stay unchanged.
