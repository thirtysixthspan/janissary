<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the pull request description's behavior examples so the seeded record's references match the exported array.

Existing Issue: The whole-store export transcript seeds its first record without a `--ref` flag yet shows that record with `refs` of `["src/a.ts"]`, and the How to verify Setup paragraph repeats the same flagless seed, while the test the transcript cites seeds with `--ref src/a.ts`. Severity: 2/10

Existing Risk: 3/10 - A reader reproducing the transcript sees export appear to invent references and may misjudge the read path or propose code changes to match a false example.

Proposal Risk: 1/10 - Only the description's transcript and Setup seed change to match the anchored test; no code changes and the real export behavior stays pinned by the existing tests.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2311 "correct the behavior examples so the seeded record's references match the exported array". In the pull request description, add `--ref src/a.ts` to the first `memory record` seeding command in the Whole-store export transcript and to the Setup paragraph of How to verify, so the shown `refs` value follows from the seed exactly as it does in `src/commands/memory.test.ts`; the filtered-export and MCP examples use that same seeded store and then match too. If the example is instead meant to seed no references, drop the `refs` value from the expected arrays in all three examples and keep that choice consistent. Do not change `src/memory/actions.ts`, `src/memory/records.ts`, or any test: `src/memory/actions.test.ts` and `src/commands/memory.test.ts` already pin the real field order and reference handling. Re-read every transcript after editing so each expected field follows from the commands shown.
