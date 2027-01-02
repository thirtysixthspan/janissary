<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No audio test isolates a single stamp field, so dropping one field from the unchanged-track check passes.
Severity: 5/10, Risk: 4/10
This misses *Covers boundaries* and *Rejects a wrong implementation*. In `src/plugins/audio/activate.test.ts`, "registers a changed queued file afresh at its same index instead of queueing it twice" changes size (1500 to 3000 bytes) and modification time together, "keeps the queued reference and index when a queued file is opened unchanged" leaves every stamp field equal, and "registers a queued file that held no stamp afresh once it can be read" covers only a missing stamp; no case holds all stamp fields fixed while changing one, such as a same-size same-modification-time rename replacement or a resize with the modification time restored. `sameStamp` in `src/plugins/audio/activate.ts` compares size, modifiedMs, device, and inode in its own copy of the check, separate from the helper comparison in `src/plugins/files.ts` that the files tests isolate, so a version comparing only size and modification time passes all three audio cases, as would one dropping size or modification time alone because the changed-file case moves both.
A queued track replaced by a rename that preserves size and modification time would keep its old reference, so the client, which restarts playback on a new reference, would not restart, and the suite would stay green.

