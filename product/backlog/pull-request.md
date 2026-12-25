<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* A link destination with escaped parentheses is checked against a filename containing literal backslashes, so the existing file is reported missing.
Severity: 3/10, Risk: 2/10
`parseLinkAt` and `parseDestination` in `scripts/demo-video/script.mjs` skip an escaped `\(` or `\)` while finding the destination end and return the raw token `data/a\(1\).md` for `[x](data/a\(1\).md)`, resolving backslash escapes in spoken text through `flattenInline` and `scanLine` but never in the destination, and `decodeDestination` in `scripts/demo-video/files.mjs` only percent-decodes, so `checkFiles` looks up a filename with literal backslashes and reports it missing although `data/a(1).md` exists. `scripts/demo-video/script.test.mjs` pins the raw escaped destination as collected and `scripts/demo-video/files.test.mjs` covers percent-decoding, and no case checks an escaped-parenthesis destination against the existing file through `checkFiles` or the entry point.
An author who spells a parenthesized filename with the valid markdown escapes gets a false missing-file failure from `check` for a file that is present, with the backslash-laden path in the message giving no hint that the balanced or angle spelling of the same destination would pass.


* No fence case opens a second fence after closing a first, so the recorded fence length from a closed fence is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `parseScript` in `scripts/demo-video/script.mjs` records `fenceLength` when a fence opens and closes it only at a marker of the same character whose run is at least that length and whose remainder is whitespace. In `scripts/demo-video/script.test.mjs`, 'keeps a longer fence open past a shorter nested fence example', 'does not close a fence at a fence line carrying an info string', 'closes a fence at a longer run of the same character' and 'closes a fence at a run followed only by trailing whitespace' each open exactly one fence, pinning the length and remainder rules for a first fence; no case closes one fence and opens another of a different length, such as a three-backtick fence followed by a four-backtick fence containing a three-backtick line, whose promised result is that the shorter line stays fenced and only a four-backtick line closes the second fence. Leaving `fenceLength` at the first fence length passes every case.
In a script with two code examples whose second fence is longer than its first, a shorter fence line inside the second example would close it early, so fenced lines would be treated as spoken or direction text and any voice, link or hold among them would be collected instead of shielded.

