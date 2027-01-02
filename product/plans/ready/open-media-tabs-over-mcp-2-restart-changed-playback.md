# Restart changed audio and video playback on a new reference

**Complexity: 5/10** — ~55 added lines, 4 files, 9 requirements (p=5.71)

Source plan: `./product/plans/complete/open-media-tabs-over-mcp.md`. This subplan depends on `open-media-tabs-over-mcp-1-reload-image-video-tabs.md`.

## Goal

When the server hands a video or audio tab a new reference because its file changed, playback starts from the beginning for that new reference, and an unchanged track that is already playing is never restarted. For audio this also delivers the queued-track reload itself, in the same playlist position.

## Requirements

1. If a queued audio file changed, opening it again plays the new bytes from the start, stays at the same playlist index, and becomes the current track. Source requirement 21.
2. Opening an unchanged queued track again keeps the same reference and the same playlist index, and the file is not registered again. Source requirement 22, audio half.
3. Opening the already-current unchanged track again does not restart playback, so its timeline position stays as it was. Source requirement 22, audio half.
4. A queued track with no recorded stamp is treated as changed on the next open.
5. `appendTrack` puts a changed track in place of the queued entry with the same path, at the same index, rather than appending it as a second entry.
6. In the video tab, a new reference starts playback only if the tab is visible at the moment the new reference arrives. Source requirement 20, video playback half.
7. A video reference that arrived while its tab was hidden never starts playback when the tab is switched to later. Source requirement 20, video playback half.
8. A new video reference clears an earlier playback failure recorded for the old reference, so the player and its capture button show again. Source requirement 20, video playback half.
9. In the audio tab, a new reference for the same track path starts playback from the beginning. Source requirement 21, playback half.

## Design decisions

- Detect audio change with the same stamp `open-media-tabs-over-mcp-1-reload-image-video-tabs.md` uses for image and video — the file's size and its modification time rounded to whole milliseconds — computed in the audio plugin's `activate` from `statSync` and held in a map keyed by path alongside the playlist it already owns (Assumptions 3 and 9). Record the stamp when a track is first queued and when it is replaced, and record none when the stat fails. Clear the map in the same created-tab reset that empties the playlist, and delete a track's stamp on `remove-track`, so the map holds exactly the queued tracks. A queued track with no stamp is treated as changed (requirement 4).
- In `queue`'s update path, decide changed before the `updateTab` factory runs: look the path up with `trackIndex` (Existing functionality 1) and compare the current stamp with the recorded one. The caller registers the file again, inside the factory, only when the track is new or changed (Assumption 3); when it is unchanged it passes the queued entry itself to `appendTrack`, so the unchanged track keeps its reference (requirement 2). The created-tab branch always registers, because its playlist starts empty (Assumption 9).
- `appendTrack` in `src/plugins/audio/playlist.ts` replaces the same-path entry it today keeps and merely jumps to (Assumption 2): the length and every other entry and their order stay as they were, the given track sits at the same index, that index becomes current, and the payload size is the caller's size for the file. The replaced entry's old reference is not unregistered on its own; the host releases a tab's references when the tab closes, as today.
- In `web/src/plugins/video/VideoTab.tsx`, trigger the start-on-open effect by `video.url` alone, once per reference instead of once per mount (Assumptions 4 and 8). The effect reads `capabilities.active` as it stands when the effect for that reference runs, not the mount-time capture in `activeOnMount`, which goes away (Assumption 5); `active` is not a trigger, so switching to the tab later can never run the effect for a reference that arrived hidden (requirement 7). Handle the exhaustive-deps lint the way `web/src/plugins/audio/AudioTab.tsx:50` already does rather than by adding `active` to the dependencies.
- In `web/src/plugins/video/VideoTab.tsx`, remember the reference that failed, `video.url` at the error, instead of a boolean (Assumption 6). The unplayable message and the missing capture button apply only while the failed reference is the current `video.url`, so a new reference shows the player again (requirement 8).
- In `web/src/plugins/audio/AudioTab.tsx`, swap the start effect's `track?.path` dependency for `track?.url`, update its exhaustive-deps comment to name the reference as the identity, and keep `active` in the dependencies and the guard exactly as today (Assumptions 1 and 7), so a changed file for the same path restarts playback (requirement 9) while an unchanged current track does not (requirement 3). Audio visibility gating is deliberately preserved even though it differs from video: a changed reference that arrives while the audio tab is inactive starts when the tab becomes active, as a newly queued track does today.
- No payload schema or manifest change: both references are already the payload's `url` field (Assumptions 7 and 8) and the audio manifest already declares `updateTab` (Existing functionality 3). The server keeps deciding which file a tab shows and when it reloads, and client changes stay in `web/src/plugins/video/` and `web/src/plugins/audio/`.

## Preserved behavior

1. Opening a queued track again jumps to it as the current track and must never queue it twice, not even when the file changed and its entry is replaced. Pinned by `jumps to a track already queued instead of queueing it twice` in `src/plugins/audio/playlist.test.ts`.
2. A re-render does not restart a playing video and must never call `play` again for the same reference. Pinned by `does not restart the video when the view re-renders` in `web/src/plugins/video/VideoTab.test.tsx`.

## Assumptions

1. The audio player starts a track when its path changes, not its reference, at `web/src/plugins/audio/AudioTab.tsx:50`, `[active, track?.path]`.
2. `appendTrack` today finds a same-path entry and only moves the current index to it, keeping the old entry, at `src/plugins/audio/playlist.ts:16`, `playlist.tracks.findIndex((entry) => entry.path === track.path)`.
3. The audio opener registers the file on every queue today, in both the created-tab and update factories, at `src/plugins/audio/activate.ts:41` and `src/plugins/audio/activate.ts:46`, `track(resources.registerFile(file))`.
4. The video start-on-open effect today runs once per mount, at `web/src/plugins/video/VideoTab.tsx:39`, `}, []);`.
5. Video visibility today is captured at mount only, at `web/src/plugins/video/VideoTab.tsx:29`, `const activeOnMount = useRef(capabilities.active);`.
6. A video playback failure today is a plain boolean not keyed by reference, at `web/src/plugins/video/VideoTab.tsx:24`, `const [failed, setFailed] = useState(false);`.
7. The audio track reference is the payload's `url` field, at `src/plugins/audio/shared.ts:14`, `url: string;`.
8. The video reference is the payload's `url` field, at `src/plugins/video/shared.ts:11`, `url: string;`.
9. The audio plugin keeps its playlist in the `activate` closure and resets it to empty when the opener creates the tab, at `src/plugins/audio/activate.ts:41`, `appendTrack(emptyPlaylist(), track(resources.registerFile(file)), size)`.

## Existing functionality

1. Looking a queued track up by path, at `src/plugins/audio/playlist.ts:26`, `export function trackIndex(playlist: AudioPayload, path: string): number`, reused by the caller to decide whether the opened path is already queued.
2. A fresh registration always minting a new reference, at `src/tab/file-registry.ts:9`, `const id = String(++this.counter);`, so registering a changed file again is enough to give it a new reference with no registry change.
3. The `updateTab` capability the audio plugin already declares, at `src/plugins/audio/manifest.ts:37`, `'updateTab'`, used by its opener to publish the playlist.

## Implementation steps

Step 2 lands after step 1 in this subplan, so the client effect keys on the new audio reference step 1 delivers; the new video reference it keys on is the one `open-media-tabs-over-mcp-1-reload-image-video-tabs.md` already landed. Each step leaves the tree green.

1. Audio reload on reopen. In `src/plugins/audio/activate.ts`, beside the playlist the closure already owns, add the stamp map with the lifecycle in Design decisions, compute each opened file's stamp once in `queue`, and in the update path register again only for a new or changed track while passing the queued entry itself for an unchanged one; delete the stamp in the `remove-track` intent. Make `appendTrack` in `src/plugins/audio/playlist.ts` replace the same-path entry in place. Update the queued-track reload rule in `product/specs/audio-tab.md` and the audio opener paragraph in `product/specs/open.md`. Build and check with `$janissary/scripts/run.mjs check-diff`.
2. Client playback for a new reference. In `web/src/plugins/video/VideoTab.tsx`, remove the mount-time `activeOnMount` capture, trigger the start effect on `video.url` while reading current `active` inside it, and key the failure memory by `video.url`. In `web/src/plugins/audio/AudioTab.tsx`, trigger the start effect on `track?.url` and keep `active` as a dependency and guard. Update the start-on-open rule in `product/specs/video-tab.md` and `product/specs/audio-tab.md`. Build and check with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Video and audio tabs keep their layout, controls, key bindings and accessible names, and no key binding is added.
2. A changed video loads the new file in the same tab and starts from the beginning when its tab is visible at that moment. A reference that arrived while hidden never starts on a later tab switch, as today, and a new reference also clears the earlier failure message, bringing the player and its capture button back.
3. A changed audio track keeps its playlist index, becomes current, and starts the new bytes from the beginning. An unchanged track keeps its reference and index and becomes current as today; if it was already current its timeline position is untouched, and if it was not, jumping to it starts it as today.
4. Audio keeps its existing visibility gating, which differs from video by design: a changed track that arrives while the audio tab is inactive starts when the tab becomes active, exactly as a newly queued track does today.
5. A file the browser cannot decode shows what it shows today: the video message with its button for the current reference, or the dropped-track notification for audio.

## Tests

- `src/plugins/audio/playlist.test.ts`: `appendTrack` with a same-path track carrying a new reference replaces the queued entry in place — same length, same index, other entries and their order untouched, replaced index current (requirements 1 and 5). The preserved jump-to-queued-track test stays as it is (Preserved behavior 1).
- `src/plugins/audio/activate.test.ts`: overwriting a queued file with one of a different length so its stamp differs deterministically, then opening it again, registers it exactly once more with a new reference, at the same index, as current, with no second entry (requirements 1 and 5); opening it unchanged keeps its reference and index, grows no registration, and still makes it current (requirement 2); queueing a path whose stat fails, so it holds no stamp, then creating that file and opening it again registers it afresh and replaces its entry (requirement 4).
- `web/src/plugins/video/VideoTab.test.tsx`: a new reference while visible calls `play` again (requirement 6); a new reference while inactive does not call `play`, and re-rendering that same reference active still does not (requirement 7); mounting inactive and then receiving a new reference while active does call `play` (requirement 6, pinning the removal of the mount-time capture); an error on the old reference followed by a new reference brings the player and capture button back (requirement 8); a re-render with the same reference calls `play` once only (Preserved behavior 2).
- `web/src/plugins/audio/AudioTab.test.tsx`: a new reference for the same path calls `play` again while active (requirement 9); the same reference re-rendered does not call `play` a second time (requirement 3); a new reference received while inactive calls `play` when the tab becomes active (Design decisions, preserved audio gating).

## Out of scope

- Reloading an image or video tab on the server. That is `open-media-tabs-over-mcp-1-reload-image-video-tabs.md`, and this subplan's video client only reacts to the new reference it delivers.
- Opening any media file over MCP. Those routes reuse this playback behavior and land in `open-media-tabs-over-mcp-5-wire-local-media-opening.md` and `open-media-tabs-over-mcp-9-open-remote-media-over-mcp.md`.
- Starting video playback on a later tab switch, or restarting playback on a same-reference re-render. Both stay forbidden; audio's existing activation gating is preserved instead (Design decisions).
- Unregistering a replaced audio track's old reference on its own, changing either payload schema, or changing `FileRegistry`. References stay released with their tab, as today.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then check against a scratch instance of the app: queue two audio tracks with a typed `open`, overwrite the first track's file and open it again, and confirm it stays first in the playlist, becomes current, plays the new bytes from the start, and is not queued twice. Let that unchanged track play a few seconds and open it again, and confirm playback continues from the same position rather than restarting. Open a video, let it play to its middle, switch to a shell tab, overwrite the video's file, and open it again from the shell, and confirm the same tab takes focus and starts the new file from the beginning. A duplicated track, a restarted unchanged track, or the old video restarting instead of the new one is a failure. The hidden-video cases are pinned by the `VideoTab.test.tsx` scenarios above rather than by this manual pass, because a typed reopen focuses the video tab.
