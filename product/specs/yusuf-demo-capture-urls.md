# Yusuf demo capture URLs

### Hidden capture mode

A hidden URL-parameter mode is reachable only by typing the page address. Nothing in visible UI or DOM text links to, names, or hints at it, and it adds no controls, key bindings, or focus changes. Only the query string is read, once at startup, and the entire request is validated before any camera, turntable, animation, or head state changes. A bare address, an empty query, or any invalid request leaves the standard rotating page with default camera state, no partial capture state, and full visitor input.

### Accepted parameters and validation

Only the case-sensitive parameters `area`, `angle`, `head`, and `time` are accepted. `area` must be exactly one of `front`, `profile`, `rear`, `closeup-face`, `closeup-hand`, or `closeup-banner`. `angle` is a finite decimal number of degrees setting the displayed viewing yaw, where zero is true front, positive turns the figure's front toward the viewer's right in the same direction as the automatic turn, and any finite value is normalized modulo 360. `head` is a finite decimal number of degrees in the range minus 60 to 60, setting head yaw relative to the figure's forward direction where zero is forward and positive turns toward Yusuf's own left, which is the viewer's right. `time` is a finite decimal number of seconds in the range zero inclusive to twenty exclusive, selecting the animation phase.

Numeric values must be complete base-ten decimals: an optional leading plus or minus, one or more ASCII digits, and an optional fractional part consisting of a point followed by one or more digits. Empty values, whitespace padding, non-numeric text, non-finite values, exponent notation, a leading or trailing decimal point, trailing text, repeated parameters including identical repeats, unknown parameters, and both `area` and `angle` make the whole request invalid. `area` and `angle` are mutually exclusive, and a request contains at least one parameter.

### Capture state and defaults

Omitted parameters have fixed defaults. With neither `area` nor `angle`, the capture uses the camera rig's default twenty-five-degree slight three-quarter viewing yaw and full-figure framing. Omitted `head` leaves the animation's evaluated head pose, and omitted `time` uses zero, the rest pose.

A valid request freezes the displayed viewing yaw at the requested area yaw or angle, or the default three-quarter yaw, evaluates the animation at the requested time, and holds that phase while the page stays open. It suppresses the automatic turn for the life of the page while visitor dragging and arrow keys still turn and tilt the captured view. The `front`, `profile`, and `rear` areas use displayed yaws of zero, positive ninety, and one hundred eighty degrees. The three close-up areas use zero degrees and frame their named regions; turning the figure during a close-up keeps the camera tracking the rotated region center and keeps the named region inside the viewport with margin, while the face close-up stays centered on the figure's vertical axis.

### Head override

When a head angle is requested, the model's named head control is oriented to the requested yaw relative to the figure's forward direction, starting from the head control's rest orientation relative to the figure, after animation evaluation each frame. The override changes only the head control's orientation and leaves its position, torso, body direction, turntable yaw, and every other bone as evaluated. It works whether the head control sits beneath a parent bone or is a root node with no parent, is never stored in the clip, and disappears on reload.
