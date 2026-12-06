### schedules

Open a combined view of scheduled commands across tabs. Dock the view on either side; its **+** button opens the New schedule dialog.

**Usage**

`schedules`

`schedules left`

`schedules right`

**Use cases**

- Review scheduled commands across the session.
- Keep the schedule list docked while working in another tab. Bare `schedules` on a docked tab brings it back to the center.
- Create a schedule from the New schedule dialog.
- Pause or resume a recurring project schedule from its row: the control is labeled `Pause schedule <id>` or `Resume schedule <id>`, and `Space` or `p` toggles the selected row. A paused row shows `paused` as its next run.
- A pause or resume whose save fails leaves the row as it was with no message.
- A section with no rows isn't shown, and system and tab rows with the same name stay separate. Project system rows appear here and never in a tab's floating schedule window.
- Columns size to their content, `Timing` and `Next Run` wrap when they don't fit, and a long command is shortened with an ellipsis that shows in full on hover.
- The header stays when the list is empty, so an empty docked tab can still be cycled left↔right.

**Examples**

- `schedules` opens the schedules tab.
- `schedules right` docks the schedules tab on the right.
