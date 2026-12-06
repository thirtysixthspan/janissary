<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request


* Preserve the shared-channel remote port when a harness label is reattached so an existing editor's write route cannot be orphaned.

Existing Issue: The close releaser drops the label's port entry but leaves the port attached when its channel is still shared, so a later tool port for the same label creates a second port under the same session id and overwrites the channel's navigator listener, orphaning the write route held by an already-open editor. Severity: 5/10

Existing Risk: 5/10 - A harness that closed while another tab held its channel can be reattached under the same label; an editor from the first harness then sends saves through a session whose replies go to the newer port, so the save never settles while the draft stays dirty.

Proposal Risk: 3/10 - Retaining the entry for an attached channel keeps a port alive for the channel's lifetime, which is the same lifetime the editor's write route already needs, and the entry is still removed when the channel ends.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2324 "preserve the shared-channel remote port when a harness label is reattached". In src/mcp/remote-file-port.ts, make the close releaser keep the label's map entry while its channel is still attached instead of deleting it, so a later remoteFileToolPort call for the same label and channel reuses the existing port and its navigator listener, while the ended-channel path still deletes and disposes the port. Add a regression in src/mcp/remote-file-port.test.ts that closes a harness on a still-attached channel, calls remoteFileToolPort again for that label, and asserts the same port is returned, one navigator listener remains, and a save through the original record still receives its reply. Keep the ended-channel, no-port and channel-replacement cases passing and leave the close ordering in src/mcp/manager.ts unchanged.
