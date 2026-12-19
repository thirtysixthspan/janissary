# Yusuf demo visitor controls

### Pointer drag without pointer capture

When a visitor starts a primary pointer drag and the page cannot capture that pointer, the drag still starts, the grabbing cursor appears, and the automatic turntable pauses through the same takeover path. Pointer movement anywhere in the page, including outside the canvas, continues to turn and tilt the view for the active pointer using the normal drag sensitivity. Releasing or cancelling the pointer outside the canvas ends the drag, clears the grabbing cursor, and ends the takeover once so the automatic turn resumes through its normal wait and ease path. Temporary drag tracking is removed when the drag ends, when input is cancelled by a blur, a hidden visibility change, or a disabled input gate, and when the controls are disposed, so no stale tracking remains.

### Captured pointer and keyboard behavior

When pointer capture succeeds, dragging uses the existing captured pointer path: movement and release are handled as before, capture is released only when it was actually acquired, and no temporary drag tracking beyond that path is added. Lost capture still ends the drag without releasing capture again. Arrow-key turning and tilting, blur and visibility cancellation, status-gate hold and release, and the grab and grabbing cursor contract keep their existing behavior.
