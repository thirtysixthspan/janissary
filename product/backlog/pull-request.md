<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Close the refusal reason filter's gap around Unicode line separators and C1 controls, which currently pass a check that claims to enforce one line.

Existing Issue: isSingleLine in src/harness/delegation/refusals.ts accepts every code point at or above U+0020 except U+007F, so U+0085, U+2028, and U+2029 pass even though renderers treat them as line breaks, and the colocated test only covers \n and \t. Severity: 2/10

Existing Risk: 2/10 - A refusal reason containing a Unicode line separator renders as several lines in a log or panel, so the single-line guarantee the helper exists to provide is silently false, though every current reason is a fixed internal string.

Proposal Risk: 1/10 - The stricter filter may drop a reason that legitimately contains a C1 or separator character, which is the intended fail-safe result and shows up as a missing reason rather than a malformed message.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "harden the refusal reason filter against Unicode line separators". In src/harness/delegation/refusals.ts, tighten isSingleLine so it rejects C1 controls and the Unicode line and paragraph separators as well as C0 controls and DEL, for example by testing each code point against /\p{Cc}|\p{Zl}|\p{Zp}/u while keeping the existing trim guard in refusal. Extend the "drops an empty or multiline reason" case in src/harness/delegation/run.test.ts with 'first\u2028second', 'first\u2029second', and 'nel\u0085separated' so the contract is pinned. The existing refusal contract tests for the message table, the disconnected reason, and the factory output must keep passing unchanged.


* Rename the local refusal in admitLaunch so it stops shadowing the refusal factory imported by the same module.

Existing Issue: src/harness/delegation/admission.ts imports the refusal factory while admitLaunch also names its first admission problem refusal, so inside that function the identifier refers to a launch refusal value and the factory is unreachable. Severity: 2/10

Existing Risk: 2/10 - A later edit inside admitLaunch that tries to call refusal(...) meets a confusing type error, or someone renames the import to make it compile and changes what every other function in the file resolves.

Proposal Risk: 1/10 - Renaming one local const is mechanical, and the existing admission tests exercise every branch that reads it.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2438 "stop shadowing the refusal factory in admitLaunch". In src/harness/delegation/admission.ts, rename the local const in admitLaunch to firstRefusal and update the two references in that function; leave the imported refusal factory and every invalidLaunch call site untouched, so behavior does not change. The admission tests in src/harness/delegation/run.test.ts already cover each refusal branch and must keep passing unchanged.
