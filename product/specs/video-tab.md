# Video Tab

A **video tab** is the persistent view contributed by the bundled video plugin. It plays a single video opened with `open <path>`, `video <path>`, or `play <path>` (see Open → Video plugin opener).
It is a non-agent **view tab**: it shows the video and its metadata in place of the usual transcript
and command bar, and is controlled by the player's own transport controls rather than a command line.

A video tab is created like a shell tab (see Tabs) — placed contiguously within the active tab's
group, inheriting that group's number and bar color and taking a distinct dot color. Focus moves to
the new video tab. Opening a video that is already showing in a video tab focuses that tab instead
of opening a duplicate. That holds however the same file is spelled — through a symbolic link, a
symlinked directory, or the MCP `open` tool rather than a typed `open` or the file navigator.
If the file has changed since the tab last loaded it, the tab loads the new
file; if it has not changed, reopening only focuses the tab and registers nothing again. A
replacement with different bytes counts as changed even when it has the same size and its
modification time was preserved. A different-size file counts as changed even when its
modification time was preserved. A change to the file's metadata alone, such as its permissions
or access time, with the same contents counts as unchanged, so reopening only focuses the tab. A same-size rewrite in place whose modification time is restored
likewise counts as unchanged, because no stamp field distinguishes it from a metadata-only change. A
tab opened while its file could not be read has loaded no version, so when a later open can read the
file, the tab loads it as a changed file. When the tab closes, the version it last loaded is forgotten with
it, so a later opening of the same file starts from the file as it then is.

Unlike a shell tab, a video tab has no shell, agent session, browser, transcript, or command
history, and no persisted agent state. It is a **live, in-memory view** — it is not saved and is not
restored.

### Video tab data

A video tab uses the generic **plugin** view kind and an envelope identifying plugin `video` and payload schema version 1. Its versioned payload carries the data the view needs:

- **name** — the file's name, which is also the tab's name in the tab strip.
- **location** — the file's full path.
- **size** — the file's size, human-readable.
- a **reference** the web client can load to fetch the video bytes (see Serving the video).
- the **configured player** — the name of the external application the video opener would hand this
  file to, so the view can name it when playback fails.

### Serving the video

The video's bytes are served the same way an image tab's are: opening a new video tab **registers** it,
which adds it to an allow-list and yields a reference the client can request, subject to the same
origin and authentication checks as the rest of the app. Only files the user has explicitly opened
are served; arbitrary paths are never reachable.

The host checks the video's absolute path as a stable instance key before constructing the payload, so reopening the same file focuses its existing tab. An unchanged file registers no second reference; a changed file is registered again under a new reference, so the tab loads the new bytes. The reference is owned by that tab and is unregistered whenever the tab closes, including plugin-failure teardown.

Video serving additionally honors **partial requests**. When the player asks for a specific byte
range — which is how seeking works — the server answers just that window rather than the whole
file, reporting which bytes it sent and how large the file is. A range that falls outside the file
is rejected as unsatisfiable. A request with no range still returns the whole file, so images,
Markdown, and the editor are served exactly as before. This is what makes scrubbing a long video
responsive, and what keeps a multi-gigabyte file from being read into memory to serve it.

Scrubbing abandons partial responses constantly, and each abandoned one releases its hold on the file
as soon as the player stops listening, so seeking through a long video never accumulates open files.
If the file disappears between the server sizing it and reading it, only that one partial response
is cut off; the server keeps running and the view reports its load failure as usual.

### Layout

A video tab's body has no command bar and no transcript. It shows, stacked top to bottom:

1. **Metadata** — the video's name, size, and location, in a compact header, with the Split action
   at the right edge when available.
2. **The player** itself, filling the space beneath the metadata and fitted to it, preserving the
   video's aspect ratio.

### Playback

Playback uses the platform's **native video controls** — play/pause, the timeline scrubber, volume,
and fullscreen — shown on the player itself. There is no custom transport UI and no tab-level
playback shortcuts; while the player has focus, the keyboard belongs to the native controls.

A video **starts playing when a new reference for it arrives**, without a click on the player: as
soon as its tab opens, and again when reopening a changed file loads the new file in the same tab.
Only the tab the user is looking at at that moment starts this way — a video tab restored behind
another tab when the web client reloads stays paused, so a session holding several videos never
starts all of them at once, and a reference that arrived while its tab was hidden never starts
when the user switches to the tab later. Re-rendering the same reference never restarts playback.
Switching to a video tab later never starts it either — a video the user paused stays paused.

A browser may refuse to begin playback with sound under its own autoplay policy. That refusal is
normal and silent: the video simply waits, paused, with its controls ready, exactly as it did before
it started on open. Nothing is muted to get around the refusal, and no error is reported.

### Playback survives a tab switch

Leaving a video tab does not disturb its player. Switching to another tab and back returns the video
exactly as it was left — the same position on the timeline, the same paused or playing state, and the
same volume and playback rate.

A playing video **keeps playing while its tab is not the focused one**. It is not paused, stopped, or
rewound when focus moves elsewhere; it goes on advancing in the background, audio included, and is
found further along the timeline on return. This is deliberate: a video is worth listening to while
working in another tab. The consequence is that sound can come from a tab that is not on screen — to
stop it, pause the video before leaving the tab, or close the tab, which ends playback outright.

Playback also continues while the tab is merely off to one side: a video shown in one pane of a split
view plays whether or not that pane holds the keyboard focus.

Playback state is still live and in-memory: it belongs to the open tab, not to the file. Opening the
same file again after closing its tab starts from the beginning, and nothing about playback is
persisted or restored.

### Capturing a frame

The metadata header carries a **capture** control that writes the frame currently on screen to an
image file beside the video. The capture is taken at the video's own full resolution, not the size
the tab happens to be showing it at, so shrinking the window does not shrink the result.

The file is named after the video with a numbered suffix and a `.png` extension: capturing from
`clip.mp4` writes `clip.shot-1.png`, then `clip.shot-2.png`, and so on. Numbering always starts at
one and takes the lowest name not already on disk, so repeated captures accumulate instead of
overwriting each other, and deleting an earlier shot frees its number for reuse. The result is an
ordinary image file that can be opened in the app like any other.

The name that was written is shown briefly in the header as confirmation. Nothing else is reported,
and the capture is not opened automatically.

The capture control never lets the user choose the destination. Capture is a tab-bound plugin intent, and the server derives the authoritative video path from its own tab record rather than from client input. The file always lands in the directory the video was opened
from, under the name described above — there is no prompt, no format choice, and no setting. The
control is offered only while the player is showing; there is nothing to capture from a video that
could not be decoded, and none at all for a container that only ever opens in an external player.

### Snapshot from the command line

`video snapshot <video path> at <time> <destination path>` writes the frame at a chosen time to a
chosen file, without opening a video tab. It is the one `video` argument that opens nothing: a first
word of `snapshot` selects it, and every other argument is opened as before.

- **Time** is plain seconds (`12`, `12.5`), `m:ss`, or `h:mm:ss`, each with an optional fraction on
  the seconds. In `m:ss` and `h:mm:ss`, the minutes and seconds after the first field must be below 60.
- **Paths** resolve against the working directory of the tab the command was typed in, and a leading
  `~` stands for the home directory. Either path may contain spaces: the first `at` that is followed
  by a valid time and something more divides the two.
- **Destination** must end in `.png`, `.jpg`, or `.jpeg`, which picks the image format. Its directory
  must already exist, and the file must not: the command never overwrites anything.

Frames are decoded by `ffmpeg`, which must be installed and on the `PATH`; the snapshot works for
every container the plugin claims, including the ones that only play in an external player.

A missing part of the command prints
`Usage: video snapshot <video path> at <time> <destination path>`. A missing video, a destination
with the wrong extension, a destination directory that does not exist, a destination that already
exists, and a tab whose session runs on another machine are each refused with a line naming the
problem, and nothing is written. Otherwise the decode runs in the background and its outcome arrives
as a line in the same tab: the file written on success, a note that there is no frame at that time
when the time is past the end of the video, a note that `ffmpeg` is not installed when it cannot be
found, or `ffmpeg`'s own first line of complaint for any other failure. A failed snapshot never
disables the video plugin.

### When the video cannot be played

A container in the playable set can still hold a codec the app cannot decode, and a file can be
corrupt. When playback fails, the player is replaced in place by a short message that the video
cannot be played in the app, the file's full path, and a button offering to **open it in the
configured player** (named on the button, or a generic "open externally" when no player is
configured). Nothing launches on its own — the tab stays open and the user decides. When a new
reference for the file loads, the failure recorded for the earlier reference is cleared: the
player and its capture button show again for the new file. Pressing the
button runs the video opener's external presentation for that file, exactly as `open external`
would.

This decode fallback is a normal media outcome and does not disable the plugin. Neither does a capture or external-open request the plugin considers malformed: it is refused and the tab keeps working. By contrast, a rejected or timed-out plugin chunk, incompatible payload schema, render exception, or server plugin failure disables the video plugin, closes all video tabs, and reports the standard plugin failure message. See [[tab-plugins]].

### Tab strip, closing, reordering

In the tab strip a video tab reads like any other view tab: same dot, group bar, active highlight,
and ordering, named after the file, with a close control right-aligned within the tab. Closing,
reordering, and grouping behave exactly as they do for an image tab (see [[image-tab]]) — closing
drops the tab's in-memory state and unregisters its served file, and the tab can never be moved out
of the group it was opened from.
