# Show the detach button only on harness tabs with no parent

**Complexity: 3/10** — 8 added lines across 3 production files for 5 requirements (p=4.58).

## Goal

A remote harness tab's metadata row currently always carries the detach/attach control, including on a nested child tab. Pressing it there acts on the whole shared connection and parks the parent's session too, so the control belongs only on the tab that owns the connection — a harness tab with no parent. This plan hides that one control on a parented harness tab while leaving its connection plug, host chip, and every other metadata-row action in place.

## Requirements

1. A remote harness tab that has a parent shows no detach control in its metadata bar while its session is active or provisioning. Quoted from the issue: "show the detach button in the harness metadata bar only on tabs that have no parents."
2. The same parented harness tab shows no attach control while its transport is reconnecting, because that control is the same connection-level control in its other presentation, not a per-tab action.
3. A parented remote harness tab still shows its connection plug and host chip, so its connection state stays readable from its own row.
4. A remote harness tab with no parent shows the control exactly as today: detach while healthy (disabled while provisioning, with its confirmation dialog), and attach while reconnecting.
5. A local harness tab shows no such control, with or without a parent, exactly as today.

## Design decisions

- Gate the control on the presence of a parent identity, not on whether an eligible parent tab is currently listed: the nested strip already treats siblings as present whenever the displayed tab has a parent identity, even when the parent entry itself is absent, hidden, or docked.
- Keep the connection plug on a parented tab: only the pressable control goes, since the plug is a status reading rather than an action, and the issue names the button only.
- Derive the fact once, at the layer that holds the whole tab view: `HarnessTabLayer` reads `parentIdentity` off its tab and hands a plain `hasParent` boolean down through `HarnessTab` to `HarnessTabMeta`, which renders or omits the control from props rather than reaching for tab state itself.
- Leave the shell plugin tab's own metadata row and the sessions list rows untouched: the issue names the harness metadata bar, and both of those surfaces keep their existing controls.

## Preserved behavior

1. A parentless remote harness tab offers detach, asks before detaching, and raises the detach on confirmation — the regression to avoid is the button vanishing or firing without its dialog on the owning tab. Representative test: `offers detach on a tab whose remote target is healthy` in `web/src/harness/HarnessTab.test.tsx`.
2. A parentless reconnecting harness tab offers attach with no confirmation dialog — the regression to avoid is losing the "try now" path on the owning tab. Representative test: `offers attach on a tab whose remote target reports reconnecting` in `web/src/harness/HarnessTab.test.tsx`.
3. The connection plug stays in the flags group with its channel state on remote harness tabs — the regression to avoid is the plug dropping off a parented tab along with the button. Representative test: `places a remote connection plug in the flags group after the working directory` in `web/src/harness/HarnessTab.test.tsx`.
4. The sessions list rows keep their own detach and attach buttons — the regression to avoid is this harness-row change leaking into the list. Representative test: `offers only the verbs the row carries` in `web/src/plugins/sessions/SessionList.test.tsx`.

## Assumptions

1. The server sends `parentIdentity` exactly when a tab has a parent: `src/tab/view.ts:157` spreads it in only under `tab.parentIncarnation !== undefined`, so its presence on the view is the whole test for "has a parent".
2. Parent presence is identity-based elsewhere in this feature: `web/src/harness/nested-strip-entries.ts:52` gates the parent entry and `web/src/harness/nested-strip-entries.ts:55` gates siblings on `displayed.parentIdentity === undefined`, even when no eligible parent tab is listed.
3. The control acts on the whole shared connection rather than the pressed tab: `web/src/shared/RemoteSessionButton.tsx:12` states that pressing detach parks the whole shared channel, which is why a child tab's press would take the parent's session with it.
4. The plug and the button are separate renderings fed by the same `remoteSession` prop: `web/src/harness/HarnessTabMeta.tsx:82` and `web/src/harness/HarnessTabMeta.tsx:91` draw the plug from it, while `web/src/harness/HarnessTabMeta.tsx:183` draws the button from it, so dropping the prop would wrongly drop the plug too and the button needs its own gate.
5. `HarnessTabLayer` already holds the full tab view to read the identity from: `web/src/harness/HarnessTabLayer.tsx:18` types its tab as `HarnessTabView` and `web/src/harness/HarnessTabLayer.tsx:53` already forwards that tab's fields to `HarnessTab` one by one.

## Existing functionality

1. `RemoteSessionButton` presents one control in two verbs: `web/src/shared/RemoteSessionButton.tsx:22` picks detach or attach from the session state, and its confirmation and in-flight handling need no change.
2. `remoteSessionControl` builds the state and action the row consumes: `web/src/shared/remote-session-control.ts:33` — it stays the source of both the plug's state and the button's action, and a parented tab still needs its state for the plug.
3. `HarnessTabMeta` already gates each metadata-row control on an absent-or-present prop: `web/src/harness/HarnessTabMeta.tsx:38` declares the `remoteSession` prop and `web/src/harness/HarnessTabMeta.tsx:183` renders the button only when it is set, which is the pattern the new gate follows.
4. `HarnessTab` forwards per-tab facts into that row one prop at a time: `web/src/harness/HarnessTab.tsx:86` builds `remoteSession` for remote tabs only, so a `hasParent` forward sits beside it.
5. `nestedStripEntries` already answers "does this tab have a parent, and who are its siblings and children" from `parentIdentity`: `web/src/harness/nested-strip-entries.ts:49` — this plan reuses the same identity fact rather than recomputing parentage from the tabs list.

## Implementation steps

Step 1 — thread the fact down. In `web/src/harness/HarnessTabLayer.tsx`, pass `hasParent` to `HarnessTab` as whether its tab's `parentIdentity` is set. In `web/src/harness/HarnessTab.tsx`, declare the optional `hasParent` property and forward it to `HarnessTabMeta` beside the existing `remoteSession` construction, which is unchanged so the plug keeps its state. Build command: `$janissary/scripts/run.mjs check-diff`.

Step 2 — gate only the button. In `web/src/harness/HarnessTabMeta.tsx`, declare the optional `hasParent` property with a short comment in the file's existing style, and add it to the condition that renders `RemoteSessionButton`, leaving both connection-plug conditions untouched. A parented tab then renders its plug and host chip with no pressable control, and a parentless tab renders exactly as today. Build command: `$janissary/scripts/run.mjs check-diff`.

Step 3 — pin the behavior with tests (see Tests), then update the spec and user documentation (see Verification). Build command: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Placement: the detach/attach control keeps its current slot at the right end of the harness metadata bar's action group on parentless tabs; on a parented tab that slot is simply empty, with the remaining actions (file navigator, shell, diff, transcript, connections, schedule, split) keeping their places and order.
2. Status reading: the connection plug and host chip at the start of a parented tab's row are unchanged, so the tab still reads as connected, reconnecting, or provisioning at a glance.
3. Interaction and accessibility: a parented tab has no control to focus, hover, or press — no disabled placeholder is left behind, matching how the row already omits actions it cannot offer. No key binding changes.
4. Component to match: `HarnessTabMeta`'s existing prop-gated actions, so the omission reads the same way as every other absent action in that row.

## Tests

1. `web/src/harness/HarnessTabMeta.test.tsx`, in the existing remote-session-control group: a remote tab given `hasParent` shows no `Detach session on <host>` button while active, and its connection plug is still drawn — requirement 1 and requirement 3. This fails on the old code for the button assertion, which is the assertion the old behavior violates.
2. Same file: a reconnecting remote tab given `hasParent` shows no `Attach session on <host>` button — requirement 2.
3. `web/src/harness/HarnessTab.test.tsx`: a remote harness tab rendered with `hasParent` shows neither the detach button nor an attach button, while its connection plug remains — requirements 1–3 driven through the tab component the app renders.
4. `web/src/MountedViewLayers.test.tsx`: extend the mocked `HarnessTab` to surface the `hasParent` it is handed, and assert the mocked tab for a child carrying a `parentIdentity` receives `hasParent` while its parent receives none — this pins the layer that reads the identity off the view, so a dropped forward cannot pass the lower-level tests unnoticed.
5. Existing tests named under Preserved behavior keep passing unchanged, covering requirement 4 (parentless detach and attach), requirement 5 (local tabs render no control), and the sessions list rows.

## Out of scope

- The shell plugin tab's own metadata row (`web/src/plugins/shell/ShellTabMeta.tsx`), which renders the same shared button: the issue names the harness metadata bar, and changing the plugin row is a separate decision.
- The sessions tab list rows and their detach/attach actions, which keep offering their verbs per row as today.
- Any server-side change: the view already carries `parentIdentity`, and refusing a detach raised for a child tab at the RPC boundary is not asked for.
- The remaining backlog entries about child-tab shell launches and sessions-tab child rows.

## Verification

1. `$janissary/scripts/run.mjs check-diff` after each implementation step, and again after the tests: lint, typecheck, and the related tests for the changed paths must pass.
2. Spec: `product/specs/sessions-tab.md` § "The control on a remote tab" gains the parented-harness exception — the plug stays, the control appears only on a harness tab with no parent — matching the implemented behavior.
3. Documentation: `documentation/user-documentation/tab-types/sessions.md` § "The control on a remote tab" already describes this control on every remote tab, so it gains the same exception sentence; reading both files after the edit must show the plug described as staying and the control described as parentless-only, with no other surface claiming the button moved.
4. Manual check: in a scratch instance, open a remote harness tab and confirm its metadata bar shows the detach button; open a delegated child harness tab under it and confirm its bar shows the host chip and plug but no detach button, while the parent tab's button still detaches the session. The visible failure this guards against is a detach button on the child tab.
