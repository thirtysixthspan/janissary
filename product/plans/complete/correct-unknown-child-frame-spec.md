# Correct the unknown child frame sentence in the version-53 spec

**Complexity: 1/10** — spec-only correction, no production code or tests, 7 requirements (p=3.04)

## Goal

The version-53 paragraph in `product/specs/remote-server.md` still says that a child frame for an unknown process outside an attach is dropped. The shipped routing no longer drops it: the caller's session router hands an unclaimed child frame to the caller-side projection, which projects a creation frame and ignores lifecycle or terminal frames for a run it does not hold. The paragraph is the contract an implementer reads, so leaving the old sentence in place invites a future change to re-drop the very frames the projection depends on. This plan corrects that one paragraph; no behavior changes.

## Requirements

1. The version-53 paragraph no longer states that a child frame for an unknown process outside an attach is dropped.
2. The paragraph states that, outside an attach, a child frame no process listener claims reaches the caller-side projection.
3. The paragraph states that the projection acts on a creation frame and ignores a lifecycle edge or terminal status for a run it does not hold.
4. The paragraph states that during an attach a child frame is held like output and delivered once the child's listener registers.
5. The paragraph keeps its nonempty-field sentence: every string field on a child frame is nonempty, so a frame carrying a missing or empty process id, run id, title, harness, or caller is malformed.
6. The paragraph keeps its Attach-inventory sentences, including that a held child frame for a process no tab claimed is handed to the projection when the attach settles.
7. The paragraph stays consistent with the projected-tab paragraph under Delegated runs on the far side.

## Design decisions

- Change only `product/specs/remote-server.md`. The shipped code already implements the behavior the entry describes, so there is no source or test change to make.
- Keep the sentence "A held child frame for a process no tab claimed is handed to that projection when the attach settles, so a child created after the inventory was read is still projected." The settlement path claims held child frames and forwards them to the projection; it does not discard them, so the entry's Proposal wording about discarding is not adopted.
- Describe user-visible behavior only, as the surrounding spec does: no file paths, class names, or field-level routing internals beyond the frame and field names the paragraph already uses.
- Leave the Delegated runs on the far side section untouched. The version-53 paragraph is adjusted to agree with it, not the reverse.
- No help page describes this protocol paragraph, so no help update is needed.

## Preserved behavior

1. During an attach, child frames are held and delivered in arrival order once the child's listener registers. The regression to guard against is a held frame being dropped instead of delivered. Pinned by `src/remote/channel/sessions.test.ts` "holds child frames during an attach and delivers them after the tab registers".
2. At attach settlement, held child frames are handed to the projection rather than discarded. The regression to guard against is losing a child created after the inventory was read. Pinned by `src/remote/channel/sessions.test.ts` "hands held child frames to the projection when the hold is discarded, in arrival order" and `src/remote/attach.test.ts` "projects a held child frame the inventory never named when the attach settles".
3. A replayed creation for a run already projected updates that tab instead of opening a second one. Pinned by `src/remote/attach.test.ts` "updates rather than duplicates a replayed created frame".
4. The inline code behavior is unchanged: `SessionRouter.child` keeps forwarding an unclaimed frame to `onChildFrame`, and `RemoteChildTabs` keeps its create, refresh, ignore, and close rules.

## Assumptions

1. `product/specs/remote-server.md:366` is the version-53 paragraph; the sentence to replace is "and a frame for an unknown process outside an attach is dropped".
2. `src/remote/channel/sessions.ts:204` is `private child(frame: ChildFrame): void`; with no listener and no open hold it calls `this.handlers.onChildFrame?.(frame)` (`:208`), and with a listener that does not declare the matching handler it also calls the projection (`:214`).
3. `src/remote/child-tabs.ts:59` is `private created(...)`: it refreshes an already projected run, otherwise resolves the caller and projects the tab. `:83` is `private state(...)` and `:94` is `private closed(...)`; both return without effect when the run is not projected.
4. `src/remote/channel/sessions.ts:113` is `discardUnclaimed()`, which at `:117` forwards every held child frame to `onChildFrame` before clearing the rest of the hold.
5. `src/remote/channel/pending.ts:63` is `claimChildren()`, which removes held child frames in arrival order and returns them.
6. The projected-tab paragraph at `product/specs/remote-server.md:1105` already states that a replayed creation updates rather than duplicates, and that attaching reconciles the projected set against the live Attach inventory.

## Existing functionality

1. The version-53 paragraph already names the three frames, their fields, and the Attach inventory; the correction edits one sentence in place.
2. `RemoteChildTabs` in `src/remote/child-tabs.ts` already implements the projection contract the paragraph should describe, so the wording can be verified directly against it.
3. The projected-tab paragraph under Delegated runs on the far side (`product/specs/remote-server.md:1105`) already describes the same projection from the user's side and is the consistency reference.

## Implementation steps

1. In `product/specs/remote-server.md`, rewrite the first sentence of the version-53 paragraph. Keep "Every child frame is addressed by the process id, so the caller's session router delivers it to that child terminal's listener and holds it during an attach exactly as it holds output", replace the trailing dropped-frame clause with the shipped behavior: outside an attach, a child frame no listener takes reaches the caller-side projection, which opens or refreshes the run's projected tab for a creation frame and ignores a lifecycle edge or terminal status for a run it does not hold; during an attach a held frame is delivered once the child's listener registers.
2. Re-read the full paragraph against `src/remote/channel/sessions.ts` and `src/remote/child-tabs.ts`: the nonempty-field sentence, the frames-carry-nothing-else sentence, the Attach-inventory sentences, and the settled-hold sentence all remain, and no sentence contradicts the far-side projected-tab paragraph.
3. Run `$janissary/scripts/run.mjs check-diff` to confirm the change introduces no lint or formatting failure.

## Tests

Documentation-only plan: there are no code changes, so no new tests. Verify by reading `product/specs/remote-server.md` version 53 against `src/remote/channel/sessions.ts` (`SessionRouter.child`, `discardUnclaimed`), `src/remote/channel/pending.ts` (`claimChildren`), and `src/remote/child-tabs.ts` (`created`, `state`, `closed`, `close`), and by confirming the existing projection tests named under Preserved behavior still pass.

## Out of scope

- Any source, test, or behavior change.
- `documentation/user-documentation/` and `documentation/developer-documentation/`, which `update-documentation.md` owns.
- Help pages; no command, flag, or key binding changes.
- Editing the Delegated runs on the far side section.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read `product/specs/remote-server.md` at the version-53 paragraph and confirm: it no longer says an unknown-process child frame outside an attach is dropped; it says the frame reaches the caller-side projection; it distinguishes a projected creation from an ignored lifecycle or terminal frame for an unheld run; it keeps the nonempty-field and Attach-inventory sentences; and it agrees with the projected-tab paragraph under Delegated runs on the far side. The edit is incomplete if any of the old dropped-frame claim survives or if the settlement sentence contradicts the inventory paragraph.
