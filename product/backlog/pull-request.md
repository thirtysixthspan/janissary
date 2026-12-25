<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No single-clip assembly asserts the ffmpeg arguments, so the one-clip audio mix and captions input index are never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `encodeArgs` in `scripts/demo-video/assemble.mjs` derives the captions input index as `clipEntries.length + 1` and the `amix` input count from the clip entries. In `scripts/demo-video/assemble.test.mjs` the two-clip success case pins `3:0` and `amix=inputs=2`, while the one-clip cases assert only the concat list or the chosen clip path; the entry success case in `scripts/demo-video.test.mjs` is also one clip but its fake ffmpeg ignores its arguments and writes the output. No case asserts the one-clip filter (`amix=inputs=1` with a single delayed label) or the captions map `2:0`. Hardcoding the two-clip values passes every case.
A one-clip demo - the shape of the entry fixture itself - would fail a real encode, referring to a missing second audio label and mapping the wrong input as subtitles, while the whole suite stayed green because every fake encoder accepts any arguments.


* No assemble case has the same clip measurable in both committed and waiting files, so the committed-first choice is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `resolveClips` in `scripts/demo-video/assemble.mjs` probes the committed narration file first and records it when measurable, probing the waiting file only when the committed file is absent or unmeasurable. In `scripts/demo-video/assemble.test.mjs` the success case gives the first clip only a committed file and the second only a waiting file, and the fallback case gives one clip an unmeasurable committed file with a measurable waiting file; no case writes both files for one clip with different durations, whose promised result is the committed path and duration in the encode arguments and captions and no probe of the waiting file for that clip. Checking waiting first passes every case.
Regenerating a clip into temp/ and then assembling would mix the waiting version into the MP4 while the committed version is the one the code intends to prefer, with its duration driving the captions, and no case would notice the swap.


* No assemble case feeds a missing, corrupt or structurally invalid take.json, so the take guards are never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers error and empty cases*: `readTake` in `scripts/demo-video/assemble.mjs` rejects an unreadable or unparseable take.json, a non-object take, non-finite or non-positive start/end, an empty frames list, a frame file that is not a basename and a frame without a finite timestamp, and `resolveClips` rejects a non-finite clip offset. Every assemble case in `scripts/demo-video/assemble.test.mjs` and the entry fixture in `scripts/demo-video.test.mjs` writes a valid take via `writeTake`/`writeAssembleTake`; no case omits take.json, writes invalid JSON or a non-object, sets `end <= start`, empties `frames`, uses a frame file such as `../outside.jpg`, omits a frame timestamp, or puts a non-finite clip offset in the take, whose promised results are the corresponding take.json errors with frames kept and no encode. Deleting these guards passes every case, and the frame cleanup loop deletes by the unvalidated take file names.
Assembling after a failed or absent recording, or from a hand-edited take, would crash with opaque errors deep in assembly instead of the pinned take errors, and a traversal frame name could delete a file outside the output directory during cleanup.


* No caption case splits at punctuation followed by a non-space, rounds a fractional cue boundary, or reaches a minute or hour timestamp.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `splitSentences` in `scripts/demo-video/captions.mjs` suppresses a split when the character after `.`, `!` or `?` is not whitespace (separately from the decimal-point digit exception), and `formatTimestamp` rounds fractional milliseconds and computes minute and hour fields. In `scripts/demo-video/captions.test.mjs` the decimal case (`Pi is 3.5 today.`) pins the digit exception, every other sentence boundary is punctuation followed by a space or end of text, every cue time is a whole number of milliseconds below four seconds chosen to divide evenly, and the proportional boundaries are exact. No case uses `Hello.World` or an abbreviation such as `Use e.g. this.` (promised: one caption for the former; `Use e.g.` then `this.` for the latter), a boundary like 666.67 ms (promised: rounded to 667), or a cue at or past 60 seconds (promised: minute and hour fields). Splitting at every punctuation mark, truncating timestamps, or always printing zero minutes passes every case.
Real narration contains abbreviations and runs for minutes, so captions would fragment at abbreviations, drift by truncation at fractional boundaries, and misstate every timestamp after the first minute of a take.

