<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Correct the technical debt of a remote protocol spec whose version history still ends at 50 after this commit bumped the wire contract to 51.

Existing Issue: The remote protocol spec's version history stops at version 50 and its version-49 paragraph says the local side serves only the question tool, while the code now declares version 51 and relays open and edit with launch identity. Severity: 6/10

Existing Risk: 5/10 - A remote operator pairing an older peer diagnoses the handshake refusal against a spec that calls version 50 the final bump, so the intended version guard is mistaken for a defect in this feature.

Proposal Risk: 2/10 - Only spec prose changes, so the worst outcome is a remaining wrong sentence; the wire behavior is already pinned by the protocol tests, and reading the history against the constant is the check that catches a bad edit.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "update the remote protocol spec for version 51 and the file-tool relay". In product/specs/remote-server.md add a protocol-version-51 paragraph in the file's established style, naming the optional sourceId and fileTool fields added to mcp-call and stating that a version-50 peer would drop the fields the local side needs to authorize a relayed file tool, which is why the exact-version handshake refuses the pairing. In the version-49 paragraph replace the claim that the local side serves only question with the current behavior that open and edit are also relayed, keeping that paragraph's replay, cancellation and mcpPending wording intact. Leave src/remote/protocol.ts unchanged because its version-51 comment already records the rationale. Verify by reading the spec's version history end to end against the constant in src/remote/protocol.ts and the mcp-call decoder in src/remote/frame/decode.ts; no behavior test is needed for a prose-only change.


* Correct the technical debt of a remote relay spec that still says only the question tool crosses the session link.

Existing Issue: The remote relay section says a call naming any tool other than question fails with the unknown-tool error and that only question travels back to the local process, while this commit relays open and edit with a verified launch identity. Severity: 5/10

Existing Risk: 4/10 - An operator concludes remote file tools are unsupported and works around them, or assumes a shared endpoint bearer can open files, so the scoped-bearer authorization boundary is misunderstood.

Proposal Risk: 2/10 - Only the relay prose changes, so the worst outcome is a remaining wrong sentence; the relayed shapes and refusals are already covered by the relay tests, and comparing the prose with the implementation is the check that catches a bad edit.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "update the remote relay spec for file tools and launch identity". In product/specs/mcp-server.md's Remote relay section, state that open and edit travel back to the local Janissary over the session link in addition to question, that the frame carries the verified launch identity resolved from the harness PTY id rather than a caller-supplied label together with a file-tool marker, and that the far side refuses a file call made with only the shared endpoint bearer or an unregistered identity. In the local-checks paragraph replace the claim that every tool other than question fails with the unknown-tool error with the current behavior that open and edit are decoded and validated and an unmatched identity is refused with Unauthorized. Verify the rewritten prose against src/remote/mcp-relay-call.ts, src/remote/serve-mcp.ts and the relay tests in src/remote/mcp-relay.test.ts and src/remote/serve-mcp.test.ts so the documented refusals match what the code returns.
