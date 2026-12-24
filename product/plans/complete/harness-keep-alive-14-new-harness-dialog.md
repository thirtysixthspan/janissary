# Keep-alive fields in the New harness dialog

**Complexity: 5/10** — ~45 added lines, 3 files, 9 requirements, 17 scenarios (p=5.71)

Source plan: `product/plans/complete/harness-keep-alive.md`. This is subplan 14 of that plan. It depends on `harness-keep-alive-1-keep-alive-setting-command.md` (the shared check and digits-only reader the dialog uses, and the command flags it builds). It is the last producer of the setting; after it every launch surface in the source plan exists.

## Goal

Let a user set keep-alive from the New harness dialog with two fields after Auto-resume, so the dialog builds exactly the command the parser in subplan 1 accepts — and refuses to create a harness the command would refuse.

## Requirements

1. The New harness dialog has an interval field and a limit field for keep-alive, placed after the Auto-resume checkbox and before the Model field. (Source requirement 8; source UI design 2 placement.)
2. A blank field — empty or whitespace only — adds nothing to the built command. (Source requirement 8.)
3. The limit field is disabled until the interval field has nonblank text. (Source UI design 2.)
4. Clearing the interval field to blank clears the limit field. (Source UI design 2.)
5. Both fields stay enabled when a role is chosen, and choosing or leaving a role does not clear their values. (Source UI design 2.)
6. Both values are remembered with the rest of the dialog when it is reopened in the same app run. (Source UI design 2.)
7. Create is disabled, with no message beside the fields, while either field holds a value the command would refuse — zero, a negative, a fraction, text such as `5m`, a bad limit, or a limit shorter than the interval. A limit equal to the interval leaves Create enabled. (Source UI design 2; source requirements 3, 5, and 7.)
8. Filled fields add `--keep-alive <value>` and, when present, `--keep-alive-limit <value>` to the built command, with or without a role. (Source requirement 8's command half.)
9. The fields are text inputs with a numeric keypad hint, not browser number inputs. (Source UI design 2.)

## Design decisions

- `HarnessLaunchFields` in `web/src/harness/harness-launch-command.ts` gains two required string fields, `keepAlive` and `keepAliveLimit`, blank by default in `initialFields`, like the existing `label`, `model`, and `effort` strings (Assumptions 1 and 2). The dialog renders them as labeled text fields in `HarnessLaunchDialog.tsx`, in DOM and tab order between the Auto-resume checkbox and the Model field: `Keep-alive (minutes)` with placeholder `(off)`, then `Keep-alive limit (minutes)` with placeholder `(unlimited)`.
- The fields are text inputs carrying the numeric keypad hint, with no character filtering, masking, or minimum/maximum attributes (Requirement 9). Filtering would hide the very text that must disable Create, and a number input reports unreadable text as blank, which would silently launch without keep-alive.
- `nextFields` in `web/src/harness/harness-launch-selection.ts` clears `keepAliveLimit` whenever the resulting interval is blank after trimming, beside its existing role and per-harness clearing (Assumption 3). The clearing is not part of the entering-role block, so a role choice never clears either keep-alive field (Requirement 5).
- `buildHarnessLaunchCommand` in `web/src/harness/harness-launch-command.ts` appends each flag only when its trimmed field is nonblank, immediately after the auto-resume opt-out and before `--model` and `--effort`, and emits the trimmed text (Assumption 4). Unlike `--model` and `--effort`, the keep-alive flags are not gated on having no role, so a blank dialog builds today's command byte for byte and a role dialog carries the flags too (Requirement 8).
- A `keepAliveValid` function beside `roleValid` in `web/src/harness/harness-launch-selection.ts` takes the interval and limit strings, trims both, and answers false when either nonblank text fails the digits-only reader or the pair fails the shared check from `harness-keep-alive-1-keep-alive-setting-command.md`; a blank pair is valid. It imports that check and reader through `@shared/harness/keep-alive-setting`, the alias every `@shared` import already uses (Assumptions 8 and 9), and `canCreate` in `HarnessLaunchDialog.tsx` joins its result with the existing model and role validity, with no message beside the fields (Assumption 5; Requirement 7). The validity decision stays in the pure selection module, not in the component's JSX.
- The limit field's disabled state is derived at render from the trimmed interval's emptiness, matching `nextFields`' clearing, so a reopened dialog with both fields blank shows the limit disabled (Assumptions 3 and 10; Requirements 3 and 4). No stylesheet change is needed: the existing text-input and disabled-input rules already cover both states (Assumption 10).
- Remembering needs no new plumbing: `update` already remembers the whole next fields object on every edit, and reopening restores the remembered object (Assumption 7). Keep-alive values are restored verbatim with no reopen sanitization — an invalid remembered value reopens showing its text with Create disabled until fixed, rather than being silently cleared as a stale model is (Requirement 6).

## Preserved behavior

1. With both keep-alive fields blank, the dialog builds today's command exactly and enables Create exactly as today; the regression that must never occur is a blank field adding a flag or disabling Create. Pinned by `web/src/harness/harness-launch-command.test.ts` "builds a bare `harness <name>` when no flags are set".
2. Choosing a role still disables and clears Harness, Model, and Effort, and still submits the role command without `--model` or `--effort`; the regression that must never occur is the role change breaking that suppression (keep-alive is the new exception, not a preserved behavior). Pinned by `web/src/harness/HarnessLaunchDialog.test.tsx` "choosing a role disables and clears Harness, Model, and Effort and submits the role command".
3. Remembered selections still restore on reopen in the same app run, and a remembered model no longer in the catalog is still cleared; the regression that must never occur is adding two fields breaking the remembered round trip. Pinned by `web/src/harness/HarnessLaunchDialog.test.tsx` "restores a remembered model that is still in the catalog and clears one that is not".
4. An invalid model still disables Create silently and Return still does not submit; the regression that must never occur is widening the `canCreate` conjunction letting an invalid launch through on Return. Pinned by `web/src/harness/HarnessLaunchDialog.test.tsx` "disables Create for partial text and never submits it on Return".

## Assumptions

1. The dialog's field type lives in the command module: `web/src/harness/harness-launch-command.ts:2` `export type HarnessLaunchFields = {`.
2. Field defaults already live in one place: `web/src/harness/harness-launch-selection.ts:21` `export function initialFields(view: HarnessLaunchView): HarnessLaunchFields`.
3. Field patch handling already lives beside the defaults: `web/src/harness/harness-launch-selection.ts:56` `export function nextFields(`.
4. The built command is one pure function of the fields: `web/src/harness/harness-launch-command.ts:33` `export function buildHarnessLaunchCommand(fields: HarnessLaunchFields): string`.
5. Create enablement already conjoins per-field validity functions: `web/src/harness/HarnessLaunchDialog.tsx:55` `const canCreate = modelValid(view, fields.name, modelText) && roleValid(view, fields.role);`.
6. The Auto-resume checkbox already sits immediately before the Model field: `web/src/harness/HarnessLaunchDialog.tsx:129` `Auto-resume (--auto-resume)` followed at line 131 by `<label>Model`.
7. Remembered fields already round-trip whole: `web/src/harness/HarnessLaunchDialog.tsx:26` `const initial = remembered ?? initialFields(view);`.
8. The `@shared` alias already maps to the server `src/` tree in all three configs the client resolves through: `web/tsconfig.json:14` `"@shared/*": ["../src/*"]`, `web/vite.config.ts:51` `'@shared': fileURLToPath(new URL('../src', import.meta.url))`, and `vitest.config.ts:74` (the client project's identical alias).
9. The client already imports a pure server harness module at runtime through that alias: `web/src/harness/HarnessLaunchDialog.tsx:3` `import { EFFORT_LEVELS } from '@shared/harness/effort-levels';`, and `src/harness/effort-levels.ts:4` describes it as `Pure data with no imports, shared by` the server and the client.
10. Text inputs and disabled inputs already have their dialog styling: `web/src/theme.css:757` `.harness-launch-form input[type="text"]` and `web/src/theme.css:761` `.harness-launch-form select:disabled, .harness-launch-form input:disabled`.

## Existing functionality

1. `initialFields` at `web/src/harness/harness-launch-selection.ts:21`, `nextFields` at line 56, `modelValid` at line 30, and `roleValid` at line 37 are the dialog's field-state and validity pattern the new defaults, clearing, and `keepAliveValid` copy.
2. `buildHarnessLaunchCommand` at `web/src/harness/harness-launch-command.ts:33` already appends each optional flag only when its field is set; note `web/src/harness/harness-launch-command.ts:44` `if (!fields.role && fields.model)` and line 46 gate `--model` and `--effort` on no role — the keep-alive flags follow the append pattern without that gate.
3. `canCreate` at `web/src/harness/HarnessLaunchDialog.tsx:55` already disables Create silently for an invalid model or role, and the Create button at line 156 (`disabled={!canCreate}`) is the only place that joining takes effect; keep-alive validity joins it the same way.
4. The runtime `@shared/harness/effort-levels` import at `web/src/harness/HarnessLaunchDialog.tsx:3` is the precedent for importing the dependency-free `src/harness/keep-alive-setting.ts` module from `harness-keep-alive-1-keep-alive-setting-command.md` as `@shared/harness/keep-alive-setting`, extensionless like every other `web/src/` import; no tsconfig, Vite, or Vitest config change is needed (Assumption 8).
5. The remembered round trip already flows through `web/src/AppMain.tsx:73` `const [harnessRemembered, setHarnessRemembered] = useState<HarnessLaunchFields | null>(null);` and the dialog's `onRemember` call at `web/src/harness/HarnessLaunchDialog.tsx:51`; adding the fields to the shared type is the whole remembering change.
6. Submission already routes the fields object through `web/src/harness/useHarnessLaunchActions.ts:11` `client.send({ method: 'command', params: { text: buildHarnessLaunchCommand(fields) } });`, so no submit-path change is needed beyond the builder itself.

## Implementation steps

1. In `web/src/harness/harness-launch-command.ts`, add the required `keepAlive` and `keepAliveLimit` string fields to `HarnessLaunchFields` and append their trimmed flags in `buildHarnessLaunchCommand` when nonblank, after the auto-resume opt-out and before `--model`, with no role gate. In `web/src/harness/harness-launch-selection.ts`, add the blank defaults in `initialFields` (required, so this lands in the same step). Update the `fields()` fixture in `web/src/harness/harness-launch-command.test.ts` (line 4) with the two blank defaults and add the command tests below. Build and check: `$janissary/scripts/run.mjs check-diff`.
2. In `web/src/harness/harness-launch-selection.ts`, add the `nextFields` limit clearing and `keepAliveValid` beside `roleValid`, importing the shared check and digits-only reader through `@shared/harness/keep-alive-setting`. Build and check: `$janissary/scripts/run.mjs check-diff`.
3. In `web/src/harness/HarnessLaunchDialog.tsx`, render the two fields between Auto-resume and Model with the labels, placeholders, disabled-limit derivation, and numeric keypad hint above, and join `keepAliveValid` into `canCreate`. Add the dialog tests below. Build and check: `$janissary/scripts/run.mjs check-diff`.
4. Update the New harness launch dialog section of `product/specs/harness.md`: add the two fields to its control list between Auto-resume and Model, state the disabled-and-cleared limit, the enabled-and-remembered values with a role, silent Create disabling for refused values including text, and that blank fields add no flag. Build and check: `$janissary/scripts/run.mjs check-diff`.

## UI design

1. **New harness dialog.** Two labeled text fields sit between the Auto-resume checkbox and the Model field: `Keep-alive (minutes)` with placeholder `(off)`, then `Keep-alive limit (minutes)` with placeholder `(unlimited)`, each wrapped in its `<label>` like the Label field so the label text is the accessible name and the placeholder is only a hint. The limit field is disabled until the interval has nonblank text; both stay enabled when a role is chosen. They take the dialog's existing text-field style and tab order (DOM order: after Auto-resume, before Model), and use a numeric keypad hint on touch devices while accepting any typed text on desktop. Create is disabled, with no message beside the fields, while either value is one the command would refuse, and Return does not submit in that state, exactly as for an unknown model today. Reopening with remembered values keeps the existing focus behavior (focus lands on Create).

## Tests

Selection logic (`nextFields`, `keepAliveValid`) is covered through dialog interactions, matching the existing convention that `harness-launch-selection.ts` has no colocated test file; no new test file is created.

- `web/src/harness/harness-launch-command.test.ts`: blank and whitespace-only fields add nothing; padded values are emitted trimmed; an interval alone adds `--keep-alive`; both fields add both flags in the decided order; a role command carries both flags while still omitting `--model` and `--effort` (requirements 2 and 8).
- `web/src/harness/HarnessLaunchDialog.test.tsx`: the two fields render between Auto-resume and Model with their labels and placeholders as text inputs carrying the numeric keypad hint, the limit disabled until the interval is entered; clearing the interval clears and disables the limit; both fields stay enabled and keep their values when a role is chosen and submit the role command with the flags; both values are remembered across reopen; Create is disabled for `0`, a negative, a fraction, `5m`, a refused limit, and a limit shorter than the interval, with no text beside the fields and Return submitting nothing for the `5m` case; a limit equal to the interval leaves Create enabled (requirements 1, 3, 4, 5, 6, 7, and 9).

## Out of scope

- Changing the command's own parsing or refusals (`harness-keep-alive-1-keep-alive-setting-command.md`), which this subplan consumes.
- The MCP tool's `keepAlive` parameters (`harness-keep-alive-12-mcp-keep-alive-validation.md`, `harness-keep-alive-13-mcp-keep-alive-carrying.md`).
- A warning when the interval exceeds a known provider cache lifetime.
- Changing keep-alive on a harness that is already running; it is set at launch only.

## Verification

1. Run `$janissary/scripts/run.mjs check-diff`. It must pass.
2. In the running app, open the New harness dialog: the two fields sit after Auto-resume and before Model, and the limit is disabled until the interval has text. Enter interval `10` and limit `5`: Create is disabled with no message beside the fields. Fix the limit to `10`: Create enables. Clear the interval: the limit clears and disables. Enter interval `1` and limit `10`, choose the `planning` role: both fields stay enabled with their values, and Create launches a role harness whose creator transcript shows the synthesized command carrying `--keep-alive 1 --keep-alive-limit 10`. Reopen the dialog: both values are remembered. Enter `5m` in the interval: Create is disabled and Return launches nothing.
