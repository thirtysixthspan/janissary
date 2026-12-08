# Close a delegated Codex tab when it needs sign-in

**Complexity: 4/10** — About 46 added lines across five existing production files and seven test scenarios (p=5.13).

## Goal

Give the caller a terminal failure when a delegated Codex child needs interactive sign-in. The PR backlog asks that “if there is no existing authentication, the launch should fail and close the tab.”

## Requirements

1. On a local or remote MCP launch, fail a Codex child that displays its interactive sign-in menu before the first prompt and close the child tab.
2. Return `Codex requires sign-in on the host running this harness.` as the failed run reason. The run remains readable through the caller's receipt.
3. Discard the first task and any queued follow-ups on this failure. Keep ordinary interactive Codex launches available for signing in.
4. Recognize the sign-in screen with wrapped text and current or older sign-in choices. Let normal startup, unavailable captures, and ordinary output proceed through harness readiness as before.

## Design decisions

- Use the rendered Codex sign-in menu as the signal, based on assumption 1. Codex evaluates its own effective credential and provider configuration.
- Check for the menu before the existing child delivery loop tests readiness for the first prompt. Stop checking once the first prompt starts. Both execution hosts use the same condition.
- Fail through each launch path's existing startup failure and teardown, so the run settles before the tab close or PTY exit can change its outcome.

## Preserved behavior

1. A launch returns its receipt before provisioning. `returns the receipt before starting the run` guards the asynchronous start boundary.
2. A Codex child can start successfully on the far host. `lets a delegated child launch its own child through the same service` guards the nested launch path.
3. A local child exit latches a failure before tab close. `settles failed, not cancelled, when the exit closes the tab through the controller path` guards the distinction between failure and cancellation.
4. A child still waits for a pending question or usage-limit pause. `stays blocked on a usage-limit pause whose screen looks idle until the resume clears` guards against sending while the child is paused.

## Assumptions

1. An isolated run of Codex 0.172.0 displayed a welcome heading, numbered sign-in options, and a confirmation footer with an empty credential store. The upstream `render_sign_in_selection` supplies these options for Codex's available login methods. [Codex sign-in screen](https://github.com/openai/codex/blob/main/codex-rs/tui/src/onboarding/auth.rs)
2. `src/harness/delegation/run-service.ts:116` calls `createDelivery` when publishing the run, so the first task exists even when the caller sends a follow-up before startup.
3. `src/remote/serve-delegation-terminal.ts:13` resolves the recorded child terminal on the execution host. `src/harness/delegation/local-delivery.ts:13` resolves it through the recorded child's local tab and PTY.

## Existing functionality

1. `src/harness/delegation/delivery.ts:87` implements the shared `Delivery.tick` drain, which already checks the live terminal before dequeuing a prompt.
2. `src/harness/delegation/local-launch.ts:200` closes a failed startup after it wins settlement. `src/remote/serve-delegation-launch.ts:206` has the corresponding failure and process stop on the far host.
3. `src/harness/screen.ts:65` retains the current rendered capture. `src/remote/serve-processes.ts:128` exposes that capture for a remote process.

## Implementation steps

1. Add the login screen recognition and reason in `src/harness/delegation/codex-login.ts`. Extend `Delivery` with access to the terminal's current screen and a startup-failure callback. Check only a Codex child awaiting its first prompt, before the busy gate. Use the local terminal runtime and the far-side process table to provide the screen. Move the remote delivery construction to `serve-delegation-terminal.ts` so the launch stays within the file size limit. Connect each host to its existing failure and close path. Run `$janissary/scripts/run.mjs check-diff`.
2. Add screen and launch regression tests, then document the failed receipt and closed tab in `product/specs/harness.md`. Run `$janissary/scripts/run.mjs check-diff`.

## UI design

1. The delegated child opens in the background as usual. When Codex requests sign-in during startup, the child closes and the caller receives the ordinary failed-run event with the sign-in reason. The caller can also read that reason using `status` or `result`.

## Tests

- In `src/harness/delegation/codex-login.test.ts`, cover the current and older sign-in choices, line wrapping, and an ordinary welcome or approval prompt.
- In `src/harness/delegation/delivery.test.ts`, cover local failed settlement, close, and queued prompt discard. Verify that a Codex child can receive a task and follow-up through the same drain when no sign-in menu was shown before the first prompt.
- In `src/remote/serve-mcp.test.ts`, feed the rendered sign-in menu to a delegated Codex PTY. Check the failed result, close frame, no prompt writes, and release of the child's clone on exit.

## Out of scope

Interactive sign-in, credential files, provider authentication changes after startup, update notices, and other backlog entries.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch Janissary project, have a caller fixture launch real Codex through MCP with an isolated, empty Codex home. The receipt should reach `failed` with the sign-in reason, and the child tab should close. A run staying `running` on the sign-in screen fails the check.
