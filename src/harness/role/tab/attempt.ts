import { describeAutoApproveHarnesses, supportsHarnessAutoApprove } from '../../auto/approve.js';
import { describeAutoResumeHarnesses, detectResumeLimit, supportsHarnessAutoResume } from '../../auto/resume.js';
import { observeClaudeLimit } from '../../claude-continuation.js';
import { parseHarnessFlags, type HarnessLaunch, type HarnessRoleLaunch } from '../../command-parse.js';
import { CODEX_SIGN_IN_REQUIRED, isCodexSignInScreen } from '../../delegation/codex-login.js';
import type { RoleWalkEntry } from '../../delegation/role-walk.js';
import type { RoleSignal } from '../../delegation/role-walk-classify.js';
import { opencodeEffortRefusal } from '../../opencode-config.js';
import type { RemoteAddress } from '../../../remote/address.js';
import type { Tab } from '../../../tab/types.js';

// Per-attempt launch construction, replacement-tab selection, and capture-to-signal mapping for
// an interactive role walk: the pure half of the tab driver in `role-tab-walk.ts`. Walker state
// (snapshot, latches, ledger) stays in `delegation/role-walk.ts`; this module only turns one
// walker entry plus the typed `--role` tokens into the ordinary launch that entry's harness would
// open today, selects the unique tab matching an attempt, and turns one screen capture into at
// most one walker signal with its per-kind ledger error text.

export const ROLE_USAGE_LIMIT_MESSAGE = 'Usage limit reached.';

// The position of the `as` label token — the token immediately following the first `as`. A
// preference-shaped label there is a name, never a flag: it is neither dropped nor counted.
function labelPosition(tokens: readonly string[]): number {
  const asIndex = tokens.findIndex((t) => t.toLowerCase() === 'as');
  return asIndex === -1 ? -1 : asIndex + 1;
}

function countedTokens(tokens: readonly string[]): string[] {
  const label = labelPosition(tokens);
  return tokens.filter((_, position) => position !== label);
}

// What the flag parser counts as an explicitly requested preference, opt-outs winning: `-y`/`--yes`
// spelled exactly, `--auto-resume` case-insensitively, each suppressed by its opt-out form.
function requestsAutoApprove(tokens: readonly string[]): boolean {
  const counted = countedTokens(tokens);
  return counted.some((t) => t === '-y' || t === '--yes')
    && counted.every((t) => t.toLowerCase() !== '--no-auto-approve');
}

function requestsAutoResume(tokens: readonly string[]): boolean {
  const counted = countedTokens(tokens);
  return counted.some((t) => t.toLowerCase() === '--auto-resume')
    && counted.every((t) => t.toLowerCase() !== '--no-auto-resume');
}

// Drop an explicitly requested preference token for a harness that does not support it, mirroring
// the parser's requested definitions (an opt-out suppresses the request, so nothing is dropped
// under one) and sparing the `as` label. The saved `on` operand is blanked in the variant tokens
// and the prompt was split off before scanning, so neither can be dropped here.
export function withoutUnsupportedPreferences(tokens: readonly string[], harnessName: string): string[] {
  const label = labelPosition(tokens);
  const dropAutoApprove = !supportsHarnessAutoApprove(harnessName)
    && tokens.every((t) => t.toLowerCase() !== '--no-auto-approve');
  const dropAutoResume = !supportsHarnessAutoResume(harnessName)
    && tokens.every((t) => t.toLowerCase() !== '--no-auto-resume');
  return tokens.filter((t, position) => position === label
    || !(dropAutoApprove && (t === '-y' || t === '--yes'))
    && !(dropAutoResume && t.toLowerCase() === '--auto-resume'));
}

// The walk-wide preference pre-check, run over the snapshot before the first tab opens: an
// explicitly requested flag no enabled entry supports refuses the whole launch with the parser's
// own support error text. Opt-out forms pass unchecked, exactly as the parser treats them.
export function rolePreferenceRefusal(
  tokens: readonly string[],
  entries: readonly { harness: string }[],
): string | undefined {
  if (requestsAutoApprove(tokens) && entries.every((entry) => !supportsHarnessAutoApprove(entry.harness))) {
    return `-y/--yes is only supported for the ${describeAutoApproveHarnesses()} harnesses.`;
  }
  if (requestsAutoResume(tokens) && entries.every((entry) => !supportsHarnessAutoResume(entry.harness))) {
    return `--auto-resume is only supported for the ${describeAutoResumeHarnesses()} harnesses.`;
  }
  return undefined;
}

// One attempt's launch: the variant's tokens run through the per-harness flag parser with the
// entry's harness name (its support errors, defaults, and remote-forces-workspace rule are
// exactly a typed launch's), the entry's model and effort merged over any parsed ones, the
// walk's role (its stored spelling) carried for the metadata row, the OpenCode-effort rule run
// as a typed launch runs it, and no prompt field — the driver releases the withheld prompt
// itself once the attempt proves ready. A refusal is returned as its exact error text for the
// driver to report as the attempt's startup-refusal ending.
export function buildRoleAttemptLaunch(
  variant: HarnessRoleLaunch,
  entry: RoleWalkEntry,
  remote: RemoteAddress | undefined,
  role: string,
): HarnessLaunch | { error: string } {
  const flags = parseHarnessFlags(withoutUnsupportedPreferences(variant.tokens, entry.harness), entry.harness, remote);
  if ('error' in flags) return flags;
  const refusal = opencodeEffortRefusal(entry.harness, entry.model, entry.effort);
  if (refusal !== undefined) return { error: refusal };
  return {
    name: entry.harness,
    ...flags,
    model: entry.model,
    role,
    ...(entry.effort !== undefined && { effort: entry.effort }),
    ...(remote !== undefined && { remote }),
    ...(variant.group !== undefined && { group: variant.group }),
  };
}

export function roleReplacementTab(
  tabs: readonly Tab[],
  label: string,
  knownLabels: ReadonlySet<string>,
  entry: RoleWalkEntry,
  remote: RemoteAddress,
): Tab | undefined {
  const candidates = tabs.filter((t) => t.label !== label && t.view === 'harness'
    && t.harness?.name === entry.harness && t.harness?.model === entry.model
    && t.remote?.address === remote.address && !knownLabels.has(t.label));
  return candidates.length === 1 ? candidates[0] : undefined;
}

// The eligible signal one capture shows for an attempt's harness, with its per-kind ledger error
// text identical to the delegated walk's: the verified sign-in constant for the Codex sign-in
// menu, and the settled limit literal for a recognised limit notice — Codex's and OpenCode's
// resume detectors, and either of Claude's limit observations (its native wait or a stop).
export function roleSignalForCapture(harnessName: string, text: string): RoleSignal | undefined {
  if (isCodexSignInScreen(text)) return { kind: 'sign-in', error: CODEX_SIGN_IN_REQUIRED };
  if (detectResumeLimit(text, harnessName) !== undefined) {
    return { kind: 'usage-limit', error: ROLE_USAGE_LIMIT_MESSAGE };
  }
  if (harnessName === 'claude' && observeClaudeLimit(text).kind === 'limit') {
    return { kind: 'usage-limit', error: ROLE_USAGE_LIMIT_MESSAGE };
  }
  return undefined;
}
