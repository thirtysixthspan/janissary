# Harness delegation 7: select the child's model, effort, and OpenCode variant

**Complexity: 4/10** — ~170 added lines, 5 requirements, 7 scenarios (p=5.23).

Source: `./product/plans/complete/harness-delegation.md`
Depends on: `harness-delegation-5-local-launch.md`, `harness-delegation-6-launch-environment.md`.

## Goal

The caller chooses which model and effort the child runs. For Claude and Codex the existing command builder already translates those choices into the harness's own flags. OpenCode is different: effort has no launch flag, and a model variant must be selected through the child's private session before its first prompt. This subplan validates the requested combination against the harness capability and model catalog before a receipt or a workspace exists, reuses the existing translation where it exists, and adds one focused OpenCode session selection adapter.

## Requirements

1. The caller can select the child's model and effort. (Source requirement 11, model and effort part.)
2. OpenCode, Claude, and Codex can each be a child. (Source requirement 8, child side. The caller side and remote attachment are in subplans `harness-delegation-5-local-launch.md` and `harness-delegation-20-remote-run-host.md`.)
3. An invalid explicit model/effort combination is refused before the receipt and before provisioning. (Source requirement 26, model part; the ordering rule is in subplan `harness-delegation-2-admission-retries.md`.)
4. Harness capabilities and the model/effort combination are validated before the receipt and provisioning. (Source implementation step 2.)
5. For OpenCode, the installed capability and the requested model's supported variant list are validated before provisioning. The model and variant are applied through the delegated child's private session before its first prompt, using the terminal attached to that same session. The OpenCode provider process stays private to the delegated workspaced launch. (Source design decision “Select the variant through the private OpenCode session API.”)

## Design decisions

- **Reuse the launch translation for Claude and Codex.** `buildHarnessCommand` and `effortArg` already map a model and effort to each harness's flags (`src/harness/index.ts:19`). The delegated launch calls the same builder, so a new flag spelling cannot drift between ordinary and delegated launches.

- **OpenCode effort is verified in the session, not trusted from metadata.** Because `effortArg` returns nothing for OpenCode (`src/harness/index.ts:22`), a delegated OpenCode child's effort is applied and then read back from the actual private session before the first prompt. Janissary's own launch record is not evidence that the provider took it.

- **One adapter owns the private session.** `src/harness/delegation/opencode-session.ts` is the only module that talks to the delegated child's private OpenCode session. It validates the installed capability, enumerates the model's supported variants, applies the model and variant, and confirms the measured effort. The rest of the run service sees only a success or a refusal.

- **The provider process is scoped to the launch.** The OpenCode provider process started for a delegated child belongs to that child's workspace launch and is released with the child. It is never shared with the caller's own OpenCode process.

- **The capability probe runs once and names what is missing.** Before provisioning, the adapter probes the installed private session API once for the requested model. A missing API or an unsupported variant refuses the launch with `invalid_request` and a reason naming the missing capability or variant; no partial application is attempted.

- **The terminal is found through the PTY owner.** The adapter resolves the terminal attached to the delegated child's session through `managers.pty.terminalIdFor(tab.label)`, the same lookup `src/schedule/manager.ts:230` uses, rather than keeping its own label-to-terminal map.

- **Validation is cheap and happens first.** A harness that cannot express the requested effort, a model absent from the catalog, or a variant absent from the model's supported list refuses with `invalid_request` before the run record exists.

## Preserved behavior

1. Ordinary launches reject unknown models before spawn. They must never create a tab for an unknown model. Keep `rejects an unknown --model for a harness with a populated catalog before spawning` in `src/harness/manager.test.ts` passing. (Source preserved behavior 2.)

## Assumptions

1. Janissary's interactive harness names are Claude, OpenCode, and Codex; `src/harness/index.ts:6` defines `HARNESS_COMMANDS`. (Source assumption 1.)
2. The ordinary command builder translates explicit effort for Claude and Codex and omits it for OpenCode; `src/harness/index.ts:19` defines `effortArg`. (Source assumption 3.)

## Existing functionality

1. `src/harness/index.ts:46` defines `buildHarnessCommand`, which composes the program, probed launch args, model flag, effort flag, and MCP fragment. Reuse it for the delegated child's command.
2. `src/harness/index.ts:19` defines `effortArg`, the per-harness effort translation, with OpenCode returning `undefined`. That gap is exactly why the OpenCode adapter exists.
3. `src/models/merge.ts` and the model catalog manager already answer whether a model is known for a harness (`this.managers.models.isKnownModel` in `src/harness/manager.ts:77`). Reuse that check instead of a second catalog read.

## Implementation steps

1. Add a capability check to the delegated launch: the harness must accept the requested effort form, the model must be known for that harness, and the OpenCode variant must be in the model's supported list. It runs before the record is published. This adds the `LaunchCapabilities` seam and its checks to `src/harness/delegation/admission.ts`, which already owns every pre-record launch check, and passes the capabilities through `src/harness/delegation/run-service.ts`, which is the launch boundary that calls admission before publishing the record.
2. For Claude and Codex, pass the validated model and effort into the existing command builder and record them on the harness view as ordinary launches do. This extends `LocalLaunchOptions` and the delegated launch record in `src/harness/delegation/local-launch.ts`; the ordinary launch path in `src/harness/manager.ts` and `src/harness/tab-spawn.ts` already records model and effort on the harness view and translates them into the command, so it is reused unchanged.
3. Create `src/harness/delegation/opencode-session.ts`. It discovers the delegated child's private session through the terminal attached to it, checks the installed capability, applies the model and variant, and reads back the effective effort. A failure refuses the launch before the first prompt and settles the child. The adapter is invoked from the started edge in `src/harness/delegation/local-launch.ts`, before any first prompt could be delivered.
4. Keep the OpenCode provider process in the delegated launch's own workspace scope, and release it with the child's tab resources. No new process is started: the adapter talks to the private server the child's own `--standalone` launch already owns, and the existing tab close walk releases it.
5. Extend `src/harness/index.test.ts` and `src/harness/delegation/run.test.ts` with the cases below.
6. Update `product/specs/harness.md` §Delegated child launch with the model, effort, and OpenCode variant selection behavior: the admitted combination is validated before a run exists, Claude and Codex receive it as ordinary launch flags, and an OpenCode child's model and variant are applied to its private session before its first prompt with the measured effort confirmed. The build workflow requires every feature to be reflected in the functional specs, and that section already owns the delegated child's launch behavior.

Each numbered step ends with a green checkpoint: run `$janissary/scripts/run.mjs check-diff` and leave the tree green before the next step.

## Tests

`src/harness/delegation/run.test.ts`:

- A known model with a supported effort is admitted for each of the three harnesses.
- An unknown model is refused with `invalid_request` before a record exists.
- An effort a harness cannot express is refused.
- An OpenCode model with an unsupported variant is refused before provisioning.
- The OpenCode adapter applies the model and variant before the first prompt, and a measured effort that disagrees with the request settles the child as failed.

`src/harness/index.test.ts`:

- OpenCode model and effort support is explicit: the model reaches the command, and effort is not passed as a flag.

The preserved manager test above still passes unchanged.

## Out of scope

- Minting the memory ID (subplan `harness-delegation-6-launch-environment.md`).
- Sending the first prompt (subplan `harness-delegation-15-delivery.md`).
- Usage-limit continuation for the selected model (subplan `harness-delegation-18-continuation.md`).
- Remote model selection (subplan `harness-delegation-20-remote-run-host.md`).

## Verification

`$janissary/scripts/run.mjs check-diff`

Then start an OpenCode child from a scratch instance with an explicit model and effort, attach to its private session before the first prompt, and confirm the session reports the requested model and measured effort rather than only Janissary's launch metadata.
