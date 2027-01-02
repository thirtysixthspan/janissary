# Pin the remote media open-only gate with an edit test
**Complexity: 1/10** — 0 added production lines, 0 production files edited, 4 requirements, 1 scenario (p=2.97)

### Goal

A remote `edit` call for a media file must never take the media route: it makes no chunk copy and opens no media tab, so the suite must pin that gate in the remote relay tests. Today every remote media case sends `open`, so dropping the open-only condition from the remote gate would stay green while routing remote edits through the chunk copy and media opener.

### Requirements

1. A relayed remote `edit` for the media file `photo.png` makes no chunk request through the remote file port.
2. That relayed remote `edit` opens no media tab and starts no plugin opener for the media file.
3. That relayed remote `edit` takes the editor route through the port's whole-file read instead of the chunk copy.
4. A remote media file whose bytes are not text is refused for `edit` as not a text file and opens no editor tab, matching the local `edit` refusal.

### Design decisions

- Add the case to `src/remote/mcp-relay.test.ts` beside the existing remote media cases, using the same relay fixture and plugin host those cases install, because the reported gap is specifically the remote path.
- Send the call through the relay with `EDIT_TOOL` for `photo.png` and seed the chunk-served remote content, so a wrong media route would succeed in copying chunks and opening the image tab rather than failing on a missing file.
- Serve non-text bytes from the fixture's whole-file read for this case, using the same bytes the local png edit case writes, so the editor route reaches the same not-a-text refusal the local case pins.
- Assert the result text, the absence of chunk requests and opener calls, the whole-file read, and the absence of both media and editor tabs, so the case fails if either the chunk copy or the media tab appears.

### Preserved behavior

1. A remote `open` of an image or playable video still copies chunk by chunk and opens its media tab in the harness group after the copy completes; the representative existing test is the relayed remote media open case in `src/remote/mcp-relay.test.ts`, and the regression to avoid is the new edit case weakening or replacing that open coverage.
2. A local `edit` of a png is still refused as not a text file and opens nothing; the representative existing test is `still refuses edit on a png as not a text file and opens nothing` in `src/mcp/file/tools.test.ts`, and the regression to avoid is the remote case asserting a different refusal than the local editor route produces.
3. A remote `edit` of a text file still focuses the same remote editor through the whole-file read; the representative existing test is `focuses the same remote editor for a repeated call and moves the requested line` in `src/remote/mcp-relay.test.ts`, and the regression to avoid is the new case disturbing the shared remote fixture for text edits.

### Assumptions

1. `src/mcp/file/executor.ts:88` — `toolName === OPEN_TOOL && isMediaFile(target.relative)` is the remote open-only gate under test.
2. `product/specs/mcp-server.md:49` — `An \`open\` — never \`edit\`` states that a remote media open copies chunk by chunk, so an edit must not.
3. `src/remote/mcp-relay.test.ts:836` — `opens a remote %s in the %s tab` shows the existing remote media cases all send `OPEN_TOOL` through the relay.
4. `src/mcp/file/tools.test.ts:359` — `still refuses edit on a png as not a text file and opens nothing` pins the local editor-route refusal this remote case mirrors.

### Existing functionality

1. `src/remote/mcp-relay.test.ts:123` — `function remoteFileFixture` builds the relay, tab manager, remote port mock, and chunk mock reused by every remote case.
2. `src/remote/mcp-relay.test.ts:109` — `function installPluginHost` installs the real plugin host the media open cases use to open image, video, and audio tabs.
3. `src/remote/mcp-relay.test.ts:168` — `setRemoteFile` seeds the bytes the chunk mock serves, so the media route would have content to copy if wrongly taken.
4. `src/mcp/file/tools.test.ts:361` — `Buffer.from([0xff, 0xfe, 0xfd])` is the non-text png content the local edit refusal case writes.

### Implementation steps

Add one relayed remote edit case for `photo.png` in `src/remote/mcp-relay.test.ts` next to the existing remote media cases, reusing the remote fixture and plugin host, seeding the chunk-served content, serving non-text bytes on the whole-file read, and sending `EDIT_TOOL` through the relay. After this step, run `$janissary/scripts/run.mjs check-diff` and fix any failure before continuing. No production code changes: the gate in the remote executor already implements the open-only condition, and this fix pins it.

### Tests

The new case in `src/remote/mcp-relay.test.ts` covers requirements 1–4: a relayed `edit` of `photo.png` with chunk content seeded and non-text bytes served on the whole-file read answers the not-a-text refusal, reads the file whole through the port, makes no chunk request, starts no plugin opener, and leaves no media tab and no editor tab. The preserved-behavior cases named above remain the regression coverage for remote media open, the local png edit refusal, and remote text edit focus.

### Out of scope

Production changes to the remote gate or executor, changes to the shared remote fixture's read semantics for other cases, additional media types beyond the representative png, and spec or help changes, since the mcp-server spec already states that `open`, never `edit`, takes the remote media route.

### Verification

Run `$janissary/scripts/run.mjs check-diff` after adding the case and confirm the new case and the preserved remote media cases pass. Then verify the pin by hand: temporarily drop the open-only conjunct from the remote gate, rerun the diff check, and confirm the new case fails because chunk requests were made and an image tab opened; restore the conjunct and rerun the diff check to green before publishing.
