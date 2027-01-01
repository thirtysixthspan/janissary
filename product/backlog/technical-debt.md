# technical-debt

<!-- Accepts Change Items. Format: ai/guidelines/backlog.md -->

## ready

## development

* Keep complete UTF-8 characters at the 20,000-byte limit for monitor feeds.
Complexity: 3/10, Risk: 2/10
Change `cap` in `src/monitor/feed-diff.ts` to retain the longest complete UTF-8 prefix within the byte budget before appending the existing note with the original byte count. Keep `diffFeedEntry` for `editorFeedEntries` in `src/monitor/editor-feed.ts` and `pageFeedEntries` in `src/monitor/page-feed.ts`, and the direct call in `harnessTranscriptFeedEntries` in `src/monitor/harness-transcript-feed.ts`. Replace the split-character expectation in `src/monitor/feed-diff.test.ts` and cover exact fits and overflow. Run the three colocated feed suites for snapshots, diffs and transcript batches. Clarify the limit in `product/specs/monitoring.md` and the monitoring and web pages guides.
The shared cap slices raw bytes and decodes an incomplete final character as U+FFFD. The existing test locks in this corruption. With 19,999 ASCII bytes followed by é, the replacement takes three bytes and pushes the content itself over budget. A monitor can receive a character absent from the original text.
An off-by-one error could discard a character that fits or misreport the original length. The note still adds bytes beyond the content limit, and the cutoff can still separate combining marks from their base characters.

## deferred


## declined
