<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No fence case opens a second fence after closing a first, so the recorded fence length from a closed fence is never discriminated.
Severity: 3/10, Risk: 2/10
This misses *Covers boundaries*: `parseScript` in `scripts/demo-video/script.mjs` records `fenceLength` when a fence opens and closes it only at a marker of the same character whose run is at least that length and whose remainder is whitespace. In `scripts/demo-video/script.test.mjs`, 'keeps a longer fence open past a shorter nested fence example', 'does not close a fence at a fence line carrying an info string', 'closes a fence at a longer run of the same character' and 'closes a fence at a run followed only by trailing whitespace' each open exactly one fence, pinning the length and remainder rules for a first fence; no case closes one fence and opens another of a different length, such as a three-backtick fence followed by a four-backtick fence containing a three-backtick line, whose promised result is that the shorter line stays fenced and only a four-backtick line closes the second fence. Leaving `fenceLength` at the first fence length passes every case.
In a script with two code examples whose second fence is longer than its first, a shorter fence line inside the second example would close it early, so fenced lines would be treated as spoken or direction text and any voice, link or hold among them would be collected instead of shielded.

