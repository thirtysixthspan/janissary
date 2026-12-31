# Audio player

`audio <path>` plays an audio file in a tab:

```
audio track.mp3
play track.mp3
```

`open track.mp3` does the same thing, and so does `play <file>` — one file rather than a wildcard. All three queue the track into the one playlist rather than opening a second player. The tab shows the playing track's name, size, and location in a header, your platform's own audio controls below that, and the playlist filling the rest of the tab. The header carries a **Split** control at its right edge, so you can put the player in the other pane while you work.

There is no command line, no transcript, and no command history here, and nothing the tab does runs through a shell. The tab lands in the same [group](/user-documentation/in-depth/tabs#tab-groups) as the tab you ran the command from, with its own dot color, and takes focus; in the strip it reads like any other member of that band, so you can move it within the group, and the × after its label closes it without selecting it first.

## One tab, one playlist

<img class="agent-float" src="/agents/fariz-south-west.png" alt="" />

Unlike every other viewer, there is only ever one audio tab. Open a second file while it's there and that file joins the end of the playlist and starts playing, instead of opening a tab of its own. A session builds up a queue rather than a row of tabs.

Open a whole folder's worth at once with a wildcard, and each match queues in sorted order with the last one playing:

```
audio ~/music/*.flac
```

The same 10-match limit applies as anywhere else you [open files](/user-documentation/tab-types/opening-files#wildcards). Opening a file the playlist already holds jumps to it rather than queueing it twice.

The tab is always named `audio`, whatever is playing.

## Formats that play in a tab

These play in the app:

| Format | Extensions |
|---|---|
| MP3 | `.mp3` |
| AAC | `.m4a`, `.aac` |
| WAV | `.wav` |
| FLAC | `.flac` |
| Ogg | `.ogg`, `.oga`, `.opus` |
| AIFF | `.aiff` |

`.wma` is recognized but can't be played in the app, so it goes straight to an external player and no tab opens.

## Playback controls

<img class="agent-float left" src="/agents/hakim-south-east.png" alt="" />

The header carries five transport buttons, and each one has a key binding that works while the audio tab is the tab you're looking at. The timeline, scrubbing, and volume belong to the player's own controls underneath.

| Key | Action |
|---|---|
| `Space` | Play or pause |
| `←` / `→` | Back or forward ten seconds in the current track |
| `Shift+←` / `Shift+→` | Previous or next track |

Seeking stops at either end of the track rather than spilling into its neighbor. Switch to another tab and the keys go back to that tab, so a hidden audio tab never swallows your arrow keys. An audio tab in the other split pane ignores the bindings as well.

When you seek through a long track, the player loads only the part it needs instead of the whole file. That keeps scrubbing responsive.

While the audio tab is on screen, each track starts playing on its own as it becomes current. If your browser blocks playback with sound, the track waits paused instead, ready for the play button.

## Work the playlist

The row of the track that is playing is marked. Click any row to jump to that track. Each row carries its own remove control.

Removing the track that's playing moves you straight on to the next one. If the track you remove is the last row, the track above it becomes the playing one instead, since nothing follows it. Removing any other row leaves playback alone. Remove the only remaining row and the tab stays open on an empty playlist reading `No tracks queued`, ready to be refilled.

The playlist plays straight through and stops on the last track. Nothing wraps around and nothing is cleared, so you can replay it or step back through it by hand.

## Queue files from the file navigator

Select several audio files in a [file navigator](/user-documentation/tab-types/file-navigator), right-click one of them, and choose **Add to playlist** to queue the whole selection at once. The entry only appears when every row you selected is an audio file.

## Keep listening while you work

<img class="agent-float" src="/agents/idris-south.png" alt="" />

A playing track keeps playing when you switch away, including while the audio tab sits in an unfocused split pane and while it is docked behind another sidebar entry. Sound can therefore come from a tab you can't see. To stop it, pause before you leave, or close the tab.

The player also docks into a sidebar, so it can sit beside your work. Run `tab dock audio left` or `tab dock audio right`, and `tab undock audio` to bring it back to the center. A docked player has less room, so the header drops the track's location to keep the five transport buttons within reach. The key bindings answer while the player is the entry showing in its sidebar. See [Tabs in depth](/user-documentation/in-depth/tabs#docking-tabs-in-a-sidebar) for how sidebars work.

## Open in an external player

`open external <audio>` hands a file to a player outside the app instead:

```
open external track.mp3
```

By default that's whatever your operating system opens audio with. To name a player, add an `audio` entry under `externalViewers` in [`.janissary/config.json`](/user-documentation/getting-started/startup#configuration):

```json
{
  "externalViewers": { "audio": "VLC" }
}
```

Use the application's name as it appears on your system. The map you write replaces the built-in one rather than adding to it, so keep the `video` entry alongside it if you had one. The app reads this at startup, so restart after changing it. If no player can be launched at all, the app reports the file's path so you can open it yourself.

Holding `Shift` while you double-click an audio row in the file navigator sends it to that player too.

## When a track won't play

A file can use a codec the app can't decode, or simply be damaged. When that happens the track is dropped from the playlist and the next one starts, so one bad file never stalls a queue. If the bad track was the last row, the track above it becomes the playing one.

The player itself says nothing about the drop, and no line is written to the originating transcript. The app posts a [notification](/user-documentation/tab-types/notifications) instead: `Dropped <name> — it could not be played.` It always arrives, even while you're watching the audio tab. It goes into the notifications queue and the record file, and shows as a toast in the corner when the feed isn't on screen. Three notifications within ten seconds, such as a folder of damaged files, open the feed on their own.

By default the line also raises a desktop banner and plays the success cue. Both follow the usual focus rules and your alert settings; see [Desktop banners and bell sounds](/user-documentation/tab-types/notifications#desktop-banners-and-bell-sounds).

A track that won't decode is an ordinary media outcome, not a failure of the player itself, so the tab keeps working and nothing is disabled. A genuine plugin failure is different: it closes the audio tab and reports the standard failure line — see [Bundled plugins](/user-documentation/command-bar/plugins).

## Lifecycle

An audio tab is a live view, not saved state. The playlist belongs to the open tab, not to the files: close it and open the same track again and you start a fresh queue from the beginning. Audio tabs are not restored, and a [profile](/user-documentation/automation/profiles) will not bring your playlist back either.

Closing the tab stops playback and releases every file it was serving. Only files you've explicitly opened are ever served to the player.
