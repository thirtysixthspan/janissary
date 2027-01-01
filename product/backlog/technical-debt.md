# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

## development

* Preserve UTF-8 characters across reads of Chrome app window replies.
Complexity: 2/10, Risk: 2/10
In `src/cdp-pipe.ts`, give each `CdpPipe` a streaming UTF-8 decoder and use it in `onData` before splitting on NUL. Follow `JsonlTail` in `src/harness/transcript/jsonl-tail.ts` for decoder ownership. Keep `dispatch` and `finish` responsible for pending replies and teardown. `openApp` in `src/app-window.ts` shares the pipe between `loadFrameEnablerExtension` in `src/chrome-extension-loader.ts` and the bounds calls in `src/cdp-window-resize.ts`. Run their colocated tests and `src/cdp-pipe.test.ts`, which covers fragmented ASCII, concurrent replies, timeouts and closure. Add a split inside a multibyte character followed by another frame in the same read.
The pipe buffers partial JSON but decodes each byte chunk independently. A read boundary inside a character silently changes a page title or Chrome error message even when the assembled JSON parses successfully. The existing split test only exercises ASCII.
A decoder shared across pipes could mix unrelated replies. Keep it per instance and verify that a completed frame leaves the next reply intact. Malformed UTF-8 can still yield replacement characters.


* Keep complete UTF-8 characters at the 20,000-byte limit for monitor feeds.
Complexity: 3/10, Risk: 2/10
Change `cap` in `src/monitor/feed-diff.ts` to retain the longest complete UTF-8 prefix within the byte budget before appending the existing note with the original byte count. Keep `diffFeedEntry` for `editorFeedEntries` in `src/monitor/editor-feed.ts` and `pageFeedEntries` in `src/monitor/page-feed.ts`, and the direct call in `harnessTranscriptFeedEntries` in `src/monitor/harness-transcript-feed.ts`. Replace the split-character expectation in `src/monitor/feed-diff.test.ts` and cover exact fits and overflow. Run the three colocated feed suites for snapshots, diffs and transcript batches. Clarify the limit in `product/specs/monitoring.md` and the monitoring and web pages guides.
The shared cap slices raw bytes and decodes an incomplete final character as U+FFFD. The existing test locks in this corruption. With 19,999 ASCII bytes followed by é, the replacement takes three bytes and pushes the content itself over budget. A monitor can receive a character absent from the original text.
An off-by-one error could discard a character that fits or misreport the original length. The note still adds bytes beyond the content limit, and the cutoff can still separate combining marks from their base characters.

## deferred


## declined
