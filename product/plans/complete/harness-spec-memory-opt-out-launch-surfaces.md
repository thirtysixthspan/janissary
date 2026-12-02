# Name the New harness dialog's Memory checkbox in the harness spec's memory paragraph

**Complexity: 1/10** — one sentence of spec prose, no production code, no scenarios (p=2.07)

## Goal

The harness spec states for both the E2E browser flag and the MCP opt-out that they are available from both launch surfaces, the `harness` command and the matching New harness dialog checkbox. Its paragraph on `JANISSARY_MEMORY` still describes `--no-memory` as command-only, although the dialog now has a Memory checkbox. A reader who consults that paragraph to learn where the opt-out lives concludes the dialog cannot set it. The goal is to make the memory paragraph name both launch surfaces.

## Requirements

1. The paragraph in `product/specs/harness.md` that begins "A harness launched on this machine with MCP config also gets `JANISSARY_MEMORY`" states that the memory opt-out is available from both launch surfaces: the `harness` command and the **Memory** checkbox in the New harness dialog.
2. The added sentence says the **Memory** checkbox follows the **MCP server** checkbox, as the dialog paragraph near the top of the same file describes.
3. The added sentence is worded like the MCP config paragraph's "The opt-out is available from both launch surfaces: the `harness` command and the **MCP server** checkbox in the New harness dialog".

## Design decisions

- The sentence goes directly after the `--no-memory` sentence, which ends by saying the flag drops the id and leaves MCP on, so the opt-out and its surfaces read together.
- The wording mirrors the MCP paragraph's sentence so the two paragraphs describe their opt-outs the same way and a side-by-side read shows no contradiction.
- Nothing in `web/src/harness` changes; the dialog behavior already exists and is pinned by tests.

## Preserved behavior

1. The Memory checkbox starts checked, adds `--no-memory` when unchecked, and follows the MCP server checkbox. It must not change. Pinned by the existing tests in `web/src/harness/HarnessLaunchDialog.test.tsx`.
2. The built command carries `--no-memory` only when Memory is unchecked while MCP is on. It must not emit the flag when MCP is off. Pinned by the existing tests in `web/src/harness/harness-launch-command.test.ts`.

## Assumptions

1. The dialog paragraph already describes the Memory checkbox, its default, and its link to the MCP server checkbox: `product/specs/harness.md:81` "**Memory** sits directly after **MCP server** and starts checked".
2. The MCP config paragraph already carries the wording to mirror: `product/specs/harness.md:446` "The opt-out is available from both launch surfaces".

## Existing functionality

1. The MCP paragraph's both-surfaces sentence is the model for the new sentence: `product/specs/harness.md:446`.
2. The memory paragraph whose `--no-memory` sentence is extended: `product/specs/harness.md:450` "`--no-memory` (in any letter case) drops it".

## Implementation steps

Edit the memory paragraph in `product/specs/harness.md` to add one sentence after the `--no-memory` sentence, naming the `harness` command and the **Memory** checkbox in the New harness dialog as the two launch surfaces, and noting that the checkbox follows the **MCP server** checkbox as the dialog paragraph describes. No other file changes. Build command: `$janissary/scripts/run.mjs check-diff`.

## User interface

None. The change is spec prose describing an existing dialog control.

## Tests

The plan changes no application behavior and introduces no code, so no tests are added. The existing tests in `web/src/harness/HarnessLaunchDialog.test.tsx` and `web/src/harness/harness-launch-command.test.ts` already pin the checkbox behavior and must keep passing untouched.

## Out of scope

- Any change under `web/src/harness`.
- User and developer documentation under `documentation/`.
- The remote-launch memory behavior, which later subplans deliver.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then read the memory paragraph and the MCP config paragraph in `product/specs/harness.md` side by side: the memory paragraph should name both launch surfaces, the `harness` command and the **Memory** checkbox in the New harness dialog, in the same form as the MCP paragraph, and say the checkbox follows **MCP server**. A missing mention of the dialog checkbox, or wording that contradicts the dialog paragraph near line 81, shows the change was not made correctly.
