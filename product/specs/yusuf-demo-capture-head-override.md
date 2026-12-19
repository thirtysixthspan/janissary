# Yusuf demo capture head override

### Requested head yaw

When a capture view requests a head angle, the Yusuf demo turns the model's named head control about the figure's vertical axis to the requested angle relative to the figure's forward direction, starting from the head control's rest orientation relative to the figure. The override changes only the head control's orientation after animation evaluation and leaves its position, the torso, the body direction, the turntable yaw, and every other bone as evaluated.

### Parented and root head controls

The head override works whether the named head control sits beneath another bone or is a root node with no parent. A root head control is treated as having no additional parent orientation, so a valid capture request with a head angle still renders the requested head yaw without an error, while the result for a head control beneath a parent bone is unchanged.
