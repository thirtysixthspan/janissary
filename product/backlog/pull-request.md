<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. Accepts Problem Items, Change Items, and Work Items; format: ai/guidelines/backlog.md. -->

# pull-request

* No test recopies when the cached copy matches the modification time but not the size.
Severity: 4/10, Risk: 4/10
This misses *Covers boundaries* and *Rejects a wrong implementation*. In `src/mcp/file/remote-media.test.ts`, "returns an unchanged seeded copy after exactly one request and writes nothing" seeds a copy matching both size and modification time, while the midway refusal cases seed a copy matching size but carrying an earlier modification time, so the modification-time half of `cachedCopyMatches` in `src/mcp/file/remote-media.ts` is discriminated but the size half is not: no case seeds a copy with the reported modification time and a different size and expects the remote content to be copied and published. A version of `cachedCopyMatches` comparing only modification time passes every in-scope case.
A remote file rewritten at the same modification time with a different size would keep serving the stale cached copy instead of the new bytes, with the suite staying green.
