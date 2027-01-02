# Image tab

<img class="agent-float" src="/agents/aslan-south.png" alt="" />

View and edit images in a tab of their own. All the common formats work: PNG, JPEG, GIF, WebP, BMP, SVG, AVIF, ICO.

```
open diagram.png      view the image
edit diagram.png      crop, rotate, or flip it
```

`image <path>` does the same thing as `open`, and takes the same paths and wildcards `open` does. If that image is already open, either command focuses the existing image tab instead of creating a duplicate.

The tab shows a compact header with the file's name, size, and location, and the image fills the space below, fit to the tab: a landscape image spans the full width, while a portrait or square one fills the full height beneath the header. Its proportions stay the same, and the fit adjusts when the image loads or you resize the tab. An image tab has no transcript or command bar. In the strip the tab is named after the file, with a × close button right after the name that closes that tab without selecting it first; `image` is only the label behind `close image`, so a second image tab is `image-2`. An image tab can be reordered inside its [group](/user-documentation/in-depth/tabs#tab-groups) like any other, and the header's **Split** control moves it into the other pane — see [Working in two panes](/user-documentation/in-depth/tabs#working-in-two-panes).

Opening an image focuses its tab. If it is already open, Janissary focuses that same tab instead of making another one. The viewer's keyboard controls work only while that image is visible: a hidden image tab in another pane or behind another tab ignores them. Switching back to an image resets its zoom and pan to the centered 100% view.

![An image tab showing a pixel-art Janissary by the sea: the metadata header above the image, with the zoom percentage indicator visible in the corner.](/screenshots/image-tab.png)

## Zoom and pan

| Control | Action |
|---|---|
| `Page Up` / scroll wheel up | Zoom in, 10% per step |
| `Page Down` / scroll wheel down | Zoom out, 10% per step |
| `Escape` | Reset to 100% and center |
| Arrow keys | Pan (hold to keep panning) |
| Click and drag | Pan freely |

100% is the fit-to-tab size; zoom runs from 10% to 800%. Each press or wheel step changes it by 10%, and holding `Page Up` or `Page Down` repeats the change. While zoomed away from 100%, the current percentage is shown on the view. There are no scrollbars — reaching the out-of-view parts of a zoomed image is what panning is for. Panning with a held arrow key is continuous, and dragging follows the mouse.

## Editing an image

<img class="agent-float left" src="/agents/bilal-south-east.png" alt="" />

Click the pen-shaped **Edit image** button in the header to swap the viewer for an editing canvas. The button shows only the pen icon; its tooltip and screen-reader name both read **Edit image**. `edit <image>` opens a tab straight into it, as does `Shift`+double-clicking an image in the [file navigator](/user-documentation/tab-types/file-navigator). Picking the image from [Quick Open](/user-documentation/command-bar/quick-open) with `Cmd+P` does the same, because Quick Open issues the same `edit` command. If that image is already open, any of these focuses the existing tab and flips it to the editor rather than opening a second one.

Editing is geometry only, with five controls in the toolbar:

| Control | What it does |
|---|---|
| **Crop** | Starts with a rectangle covering the whole image. Drag it, or pull its edges and corners, and it reports the pixel size it will produce as you go. The rectangle stays inside the image; a drag stops at the edge and cannot make an empty crop. |
| **Rotate left** / **Rotate right** | Turns the image 90°, swapping its width and height. |
| **Flip horizontal** / **Flip vertical** | Mirrors it about that axis. |

Rotate and flip take effect straight away. Crop waits: adjust the rectangle, then **Apply crop** to commit it or **Cancel crop** to drop it. The header shows the current dimensions while you work.

The editor changes geometry only. It has no drawing, text, shapes, stickers, frames, filters, resize controls, or AI tools, and you can only edit one image at a time. Editing happens entirely on your machine: it needs no network and no third-party service.

### Undo and redo

Your edits are a list of steps replayed from the original, so nothing is baked in until you save. **Undo** and **Redo** in the toolbar, or `Cmd+Z` and `Cmd+Shift+Z` (`Ctrl+Z` / `Ctrl+Shift+Z`), walk that list. Making a new edit after undoing discards whatever was waiting to be redone. Like the zoom keys, the undo chords only reach the image tab on screen.

### Saving

<img class="agent-float" src="/agents/malik-south-east.png" alt="" />

**Save**, or `Cmd+S` / `Ctrl+S`, writes the edited image over the original file. There's no Save As: the destination is always the file you opened. The button stays dim until you have something to save, and the header confirms with `Saved <name>` for a few seconds afterwards. The size in the header follows the save too, which matters when the picture changes shape on disk: an SVG or an animated GIF becomes a single PNG, and the header then shows the size of the file that is actually there. Your edits stay live, so you can keep working and save again.

If a save fails, the original file stays unchanged and the edits remain unsaved in the tab. If you dock the image while a save is in flight, its successful completion still clears the unsaved marker; edits you make after starting that save stay unsaved until you save again.

Whether the tab counts as saved is a question about your edits, not about how many steps you have taken. Undoing back to exactly what was written reads as saved again, and redoing forward to it does too. A different edit applied on top of an undone one lands at the same step but is not what was written, so the tab still reads as unsaved. Two routes to the same picture are never recognised as equal, so the tab leans toward calling the work unsaved. While a dot beside the tab name marks the tab unsaved, it clears the moment the save lands. An edit you make while a save is still in flight is not covered by that save, so the dot stays until you save again.

Every save is a **PNG**, whatever the file started as. Two consequences are worth knowing before you save: an animated GIF flattens to the single frame you're looking at, and an SVG is rasterized at the size it was rendered, losing its vector nature. Both replace the original file. A saved SVG keeps its `.svg` name but contains PNG data, and it still opens as an image tab.

### Leaving the editor

**Done**, or `Escape`, returns to the viewer without discarding anything. The edit list stays live, the tab stays marked unsaved, and the pen button brings you back to exactly where you left off.

Unsaved edits aren't dropped quietly the way zoom and pan are. Closing a tab that holds them asks first, with **Save**, **Don't Save**, and **Cancel** — the same dialog an [editor tab](/user-documentation/tab-types/editor) raises, on every close path. Quitting asks about those edits the same way, one tab at a time, with **Save** replacing the original file before the app exits ([Quitting with unsaved work](/user-documentation/command-bar/commands#quitting-with-unsaved-work)). A browser reload shows the browser's own prompt. On a single-tab close, **Save** closes the tab only once the file is written; if the write fails the tab stays open with your edits intact, still marked unsaved, and **Cancel** keeps it open. In a quit, the same dialog never closes the tab.

## Lifecycle

An image tab is a live view, not saved state: zoom and pan reset when you switch away to another image tab, and image tabs are not restored. An edit in progress isn't saved either — it belongs to the open tab and stays with it if you dock the image in a sidebar or select another sidebar entry. Closing an unchanged image tab with its × button or `close` removes the view and leaves the file alone. If the image has unsaved edits, the save-changes dialog lets you save, discard the edits, or cancel and keep the tab open. Only files you've explicitly opened are ever served to the viewer.

A profile can open an image tab by its file. Launching that profile opens the image; if it was already open, Janissary reuses its tab. A profile carries nothing of the image's zoom, pan, or unfinished edits. See [Profiles](/user-documentation/in-depth/profiles) for how profiles open tabs.

To hand an image to the OS viewer instead, use `open external <image>` — see [Opening files and pages](/user-documentation/command-bar/opening-files).
