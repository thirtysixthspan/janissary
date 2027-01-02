<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* A metadata-only change to an unchanged file now counts as a change, so reopening reloads the media and resets a video instead of only focusing its tab.
Severity: 3/10, Risk: 2/10
`fileStamp` in `src/plugins/files.ts` now records the unrounded change time beside size, modification time, device and inode, and `openOrRefreshFileTab` refreshes unless every field matches, so a change-time move with identical bytes, from a permission or ownership change, a rename away and back, or an access-time update caused by the server reading the file on a relatime mount, takes the refresh path and registers a new reference. Before this range the stamp held only size and modification time, so those metadata changes left an unchanged reopen focusing only. `src/plugins/files.test.ts` covers unchanged, size-changed and modification-time-changed reopens and the new same-size preserved-modification-time cases, but no case changes only metadata between opens.
Reopening a tab after routine metadata handling reloads the image and, for video, restarts the player from the beginning paused, losing the place the user had reached, even though the media itself never changed.
