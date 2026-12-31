# Video player

<img class="agent-float" src="/agents/tahir-south.png" alt="" />

`open <video>` plays a video in its own tab:

```
open clip.mp4
video clip.mp4
play clip.mp4
```

`video <path>` is the same thing under another name, and takes the same paths and wildcards `open` does.
`play <file>` reaches the same tab by the file's type — it takes one file rather than a wildcard.

The tab shows a compact header with the file's name, size, and location, and the player fills the space below it, fitted to that space rather than stretched, so a portrait clip keeps its shape. The header carries a **Split** control at its right edge. The tab is named after the file in the strip, with its × close button right-aligned within the tab. The button closes the tab without selecting it first. The new tab lands in the same [group](/user-documentation/in-depth/tabs#tab-groups) as the tab you ran the command from, with its own dot color, and takes focus; it is an ordinary member of that band, so you can move it within the group and the rest of the strip reads it like any other tab. If that video is already open, `open <video>` focuses the existing tab instead of creating a duplicate.

## Formats that play in a tab

These play in the app:

| Format | Extensions |
|---|---|
| MP4 | `.mp4`, `.m4v` |
| WebM | `.webm` |
| Ogg | `.ogv` |
| QuickTime | `.mov` |

These are recognized but can't be played in the app, so `open` hands them straight to an external player instead — no tab opens:

`.mkv` · `.avi` · `.wmv` · `.flv` · `.mpg` · `.mpeg`

Either way, opening a video does something useful. You'll see a note in the current tab when a file goes to an external player, naming the player it went to.

## Playback controls

The video starts playing as soon as the tab opens — you don't have to click play. If your browser refuses to start playback with sound, the refusal is silent: the video waits paused with its controls ready, nothing is muted to get around the refusal, and no error is reported.

Only the tab you're actually looking at starts itself. A video tab that comes back behind another one when you reload the page stays paused, so a session holding several videos never starts them all at once, and switching to a video tab later never starts it either. A video you paused stays paused.

Video tabs are view-only, with no command bar or transcript. Use the player's built-in controls for play and pause, timeline scrubbing, volume, and fullscreen. There are no separate app shortcuts for playback. While the player has focus, the keyboard belongs to those controls.

When you seek through a large video, the player loads the part it needs instead of waiting for the whole file. That keeps scrubbing responsive.

## Playing while you work in another tab

<img class="agent-float left" src="/agents/yusuf-south-west.png" alt="" />

A playing video keeps playing when you switch to another tab. It isn't paused or rewound, and you'll find it further along the timeline when you come back, along with the volume and playback speed you set.

This means sound can come from a tab you can't see. To stop it, pause the video before you leave the tab, or close the tab. A video in one pane of a split view plays whether or not that pane has the keyboard focus.

## Capture a still frame

The camera button in the tab header saves the frame you're looking at as a PNG next to the video file:

```
clip.mp4  →  clip.shot-1.png
             clip.shot-2.png
```

Frames are captured at the video's full resolution, whatever size the tab is. Numbering starts at one and always takes the lowest unused number, so pressing the button repeatedly builds up a set instead of overwriting one file. Deleting `clip.shot-1.png` frees that number, and the next capture reuses it. The name it used appears briefly in the header.

You can't choose where it goes or what it's called — the file always lands beside the video. Open one like any other image: `open clip.shot-1.png`. A capture is written to disk and nothing else: it is not opened for you, so no image viewer appears over the tab.

The button only appears while the video is playable. There's nothing to capture from a file that wouldn't decode, or from a format that opens in an external player.

To pick the moment and the file yourself, use `video snapshot` from any tab's command line. It doesn't open the video:

```
video snapshot clip.mp4 at 1:05 frames/title.png
```

The time can be seconds (`12.5`), `m:ss`, or `h:mm:ss`, and the seconds field takes a fraction in every form (`1:05.5`, `1:02:03.25`). In `m:ss` and `h:mm:ss`, the minutes and seconds after the first field must each be below 60. The destination has to end in `.png`, `.jpg`, or `.jpeg`, its folder has to exist already, and the file itself must not, because a snapshot never overwrites anything.

Both paths resolve from the tab you typed the command in, and a leading `~` means your home directory. Either path may contain spaces: the first `at` followed by a valid time and something after it splits the video path from the destination. If that tab's session runs on another machine, the app refuses the command with `Cannot snapshot from a remote tab: its files are on another machine.`

If part of the command is missing, the app prints `Usage: video snapshot <video path> at <time> <destination path>`. The other refusals name the problem and write nothing:

- `Cannot snapshot <video path>: no such file.`
- `Cannot snapshot to <destination path>: the destination must end in .png, .jpg, or .jpeg.`
- `Cannot snapshot to <destination path>: its directory does not exist.`
- `Cannot snapshot to <destination path>: the file already exists.`

This one needs [ffmpeg](https://ffmpeg.org) on your `PATH`, and in return it works for every video format the app recognizes, including the ones that only play externally. When it finishes, a line in the tab tells you the outcome. On success it reads `Saved the frame at <time> in <video name> to <destination path>`. If the time is past the end of the video, it reads `No frame at <time> in <video name>: the video is shorter than that.` If `ffmpeg` cannot be found, it reads `Cannot snapshot <video name>: ffmpeg is not installed or not on PATH.` Any other failure shows `ffmpeg`'s first line of complaint after `Cannot snapshot <video name>:`. A failed snapshot never disables the video plugin.

## Opening in an external player

`open external <video>` hands any video to a player outside the app:

```
open external clip.mp4
```

By default that's **QuickTime Player**. To use a different one, set the `video` entry under `externalViewers` in `.janissary/config.json`:

```json
{
  "externalViewers": { "video": "VLC" }
}
```

Use the application's name as it appears on your system. Setting it to an empty string hands videos to whatever your operating system opens them with. The map you write replaces the built-in one rather than adding to it, so list every viewer you want to set in the one object. The app reads this at startup, so restart after changing it.

If no player can be launched at all, the app reports the file's path so you can open it yourself.

## When a video won't play

<img class="agent-float" src="/agents/orhan-south.png" alt="" />

Some files use a format the app recognizes but a codec it can't decode, and some files are simply damaged. When that happens the player is replaced by the message `This video cannot be played in the app.`, the file's full path, and a button that hands the file to your player — labelled `Open in <player>` with the player's name, or `Open externally` when none is configured.

Nothing launches on its own — the tab stays put and you decide. A file the app can't decode is an ordinary media outcome, not a failure of the player, so the tab keeps working. A malformed capture or external-player request is refused, and the tab keeps working too. A genuine plugin failure is different: it closes every video tab and reports the standard failure line — see [Bundled plugins](/user-documentation/command-bar/plugins).

## Lifecycle

A video tab is a live view, not saved state. Playback position belongs to the open tab, not the file: close the tab and open the video again and it starts from the beginning. Video tabs are not restored.

A [profile](/user-documentation/automation/profiles) can open a video tab by its file. Launching that profile opens the video the same way `open` would, from the beginning — a profile carries nothing about playback.

Closing a tab — via its × button or `close` — stops playback and removes the view. The file itself is untouched. Only files you've explicitly opened are ever served to the player.

To open a video from the file navigator, double-click it. Holding `Shift` while you double-click sends it to your external player instead — there's nothing to edit as text in a video. See [Opening files and pages](/user-documentation/tab-types/opening-files).
