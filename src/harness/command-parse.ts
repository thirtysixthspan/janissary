import { HARNESS_COMMANDS, HARNESS_NAMES } from './index.js';
import { describeAutoApproveHarnesses, supportsHarnessAutoApprove } from './auto-approve.js';
import { describeAutoResumeHarnesses, supportsHarnessAutoResume } from './auto-resume.js';
import { checkKeepAliveSetting, readKeepAliveMinutes, type KeepAliveSetting } from './keep-alive-setting.js';
import { parseRemoteAddress, type RemoteAddress } from '../remote/address.js';
import { isValidGroupSelector } from '../tab/groups.js';

// The `harness` command's parsing, split out of index.ts: a distinct concern from the
// shell-command-string building (shellQuote/buildHarnessCommand) that remains there.

// The launch variant of `HarnessParsed`: every field a harness tab actually opens with. Named and
// exported so the manager's `open` takes this record by name instead of the same ten fields
// positionally — four consecutive booleans followed by four consecutive optional strings, where a
// transposition typechecks and ships.
export type HarnessLaunch = {
  name: string; workspace: boolean; offline: boolean; autoApprove: boolean; browser: boolean; autoResume: boolean; mcp: boolean; memory: boolean;
  label?: string; model?: string; effort?: string; memoryId?: string; prompt?: string; remote?: RemoteAddress; group?: string; keepAlive?: KeepAliveSetting;
  // The role named at launch, in its stored spelling, when this launch came from a role rather
  // than directly from a harness name. Carried for the metadata row only; the launch itself
  // already holds the serving entry's harness, model, and effort.
  role?: string;
};

// The `--role` variant of `HarnessParsed`: the role name plus the remaining scan tokens (the
// `--role` pair removed, the group clause removed, and the `on` operand blanked) from which each
// attempt's launch is built. `remote` is always present as a key, as on `HarnessLaunch`, because
// the saved-host completion probe tests `'remote' in parsed`.
export type HarnessRoleLaunch = {
  role: string;
  tokens: string[];
  remote: RemoteAddress | undefined;
  group?: string;
  prompt?: string;
};

export type HarnessParsed =
  | HarnessLaunch
  | HarnessRoleLaunch
  | { capture: true; label: string }
  | { transcript: true; label: string }
  | { error: string };

// A usage error is replied as markdown — rendered as HTML in the transcript, and on a shell tab as
// a markdown block or its ANSI fallback — and markdown reads a bare `<label>` as raw HTML: it
// survives sanitizing as a real element and holds no visible text, while a `<name>` no renderer
// allows is dropped outright. Either way the placeholder the reader needs is gone from what is
// drawn. Escaping the angle brackets makes every one of those renderers print them, so the line
// reads as `product/specs/harness.md` words it; marked turns the escape back into a plain character
// in both the HTML and the ANSI path. The renderers are left alone, so a reply that legitimately
// carries HTML keeps rendering it.
function usage(body: string): string {
  const placeholders = body.replaceAll('<', String.raw`\<`).replaceAll('>', String.raw`\>`);
  return `Usage: ${placeholders}`;
}

// Find a `--flag <value>` pair anywhere in `tokens`. Returns the value, `undefined` if the flag
// isn't present, or an error string if the flag is present with no following value.
function findFlagValue(tokens: string[], flag: string): string | undefined | { error: string } {
  const index = tokens.findIndex((t) => t.toLowerCase() === flag);
  if (index === -1) return undefined;
  const value = tokens[index + 1];
  if (!value) return { error: usage(`harness <${HARNESS_NAMES.join('|')}> ${flag} <value>.`) };
  return value;
}

// Read the `--keep-alive`/`--keep-alive-limit` pair from `tokens`: the setting when both values
// are valid, undefined when neither flag was given, or the refusal sentence. A value the
// digits-only reader refuses is passed to the shared check as 0, a bad value, so the check's
// fixed rule order (interval value, limit value, limit without interval, shorter limit) decides
// which refusal a pair of bad values gets.
function readKeepAliveFlag(tokens: string[]): KeepAliveSetting | undefined | { error: string } {
  const interval = findFlagValue(tokens, '--keep-alive');
  if (interval !== undefined && typeof interval !== 'string') return interval;
  const limit = findFlagValue(tokens, '--keep-alive-limit');
  if (limit !== undefined && typeof limit !== 'string') return limit;
  if (interval === undefined && limit === undefined) return undefined;
  const minutes = interval === undefined ? undefined : readKeepAliveMinutes(interval) ?? 0;
  const limitMinutes = limit === undefined ? undefined : readKeepAliveMinutes(limit) ?? 0;
  const failure = checkKeepAliveSetting(minutes, limitMinutes);
  if (failure === 'bad-interval') return { error: '--keep-alive must be a whole number of minutes, 1 or more.' };
  if (failure === 'bad-limit') return { error: '--keep-alive-limit must be a whole number of minutes, 1 or more.' };
  if (failure === 'limit-without-interval') return { error: '--keep-alive-limit requires --keep-alive.' };
  if (failure === 'limit-too-short') return { error: '--keep-alive-limit must be at least the --keep-alive interval.' };
  if (minutes === undefined) return undefined;
  return { minutes, ...(limitMinutes !== undefined && { limitMinutes }) };
}

// Find an `on <address>` clause among `tokens` and parse the address that follows it. Returns
// undefined when the clause is absent, or an `{ error }` when it is present with no address or with
// an address outside the allowed character set. Kept beside `findFlagValue` rather than inlined into
// `parseHarnessFlags`, which already carries five flags plus `as` and sits near the cognitive
// complexity limit the file was previously split to respect.
function findRemoteClause(tokens: string[]): RemoteAddress | undefined | { error: string } {
  const index = tokens.findIndex((t) => t.toLowerCase() === 'on');
  if (index === -1) return undefined;
  return parseRemoteAddress(tokens[index + 1]);
}

function findGroupClause(tokens: string[]): { tokens: string[]; group?: string } | { error: string } {
  const index = tokens.findIndex((token, tokenIndex) =>
    token.toLowerCase() === 'in' && tokens[tokenIndex + 1]?.toLowerCase() === 'group');
  if (index === -1) return { tokens };
  const group = tokens[index + 2];
  if (!group || !isValidGroupSelector(group)) {
    return { error: usage(`harness <${HARNESS_NAMES.join('|')}> [options] in group <name|id>.`) };
  }
  return { tokens: [...tokens.slice(0, index), ...tokens.slice(index + 3)], group };
}

// Character span of the first `on` operand in the argument string. A saved name such as `with` or
// `build-with-ssh` is that operand, so a `with` match inside this span is not a prompt delimiter.
function onOperandSpan(rest: string): { start: number; end: number } | undefined {
  const match = /\bon\s+(\S+)/i.exec(rest);
  if (match === null) return undefined;
  const start = (match.index ?? 0) + match[0].indexOf(match[1]);
  return { start, end: start + match[1].length };
}

// Split a trailing `with <prompt>` clause off the harness command's argument string, before any
// option parsing so flag-like words inside the prompt are never scanned as options. Returns the
// options portion (`left`) plus the verbatim prompt when a standalone `with` token is present, an
// `error` when `with` has no following text, or just `left` when there is no clause.
function splitWithClause(rest: string): { left: string; prompt?: string } | { error: string } {
  const span = onOperandSpan(rest);
  const withMatch = [...rest.matchAll(/\bwith\b/gi)].find((match) => {
    const index = match.index ?? 0;
    return span === undefined || index >= span.end || index + match[0].length <= span.start;
  });
  if (!withMatch) return { left: rest };
  const index = withMatch.index ?? 0;
  const prompt = rest.slice(index + withMatch[0].length).trim();
  if (!prompt) return { error: usage(`harness <${HARNESS_NAMES.join('|')}> [options] with <prompt>.`) };
  return { left: rest.slice(0, index).trim(), prompt };
}

// The token after `on` is a saved name, not an independent keyword. Blanking it in a copy keeps every
// other token in place, so option values hold their positions while group, flag, and `as` scans skip
// a saved operand such as `in`, `as`, or `--offline`.
function withoutOnOperand(tokens: readonly string[]): string[] {
  const index = tokens.findIndex((token) => token.toLowerCase() === 'on');
  if (index === -1 || index + 1 >= tokens.length) return [...tokens];
  return tokens.map((token, position) => (position === index + 1 ? '' : token));
}

// Parse the option flags following the harness name: workspace, auto-approve, and browser
// opt-ins/outs, --offline, --model <name>, --effort <level>, `on <address>`, and a trailing `as <label>`. Split
// out of `parseHarnessCommand` so that function's own branching stays under the complexity limit.
// A present `on` forces `workspace` true, so no caller has to remember the implication: the remote
// server does nothing but workspaced launches, so a remote launch without one has no meaning.
export function parseHarnessFlags(
  tokens: string[],
  name: string,
  remote: RemoteAddress | undefined,
): {
  workspace: boolean; offline: boolean; autoApprove: boolean; browser: boolean; autoResume: boolean; mcp: boolean; memory: boolean;
  model?: string; effort?: string; label?: string; group?: string; keepAlive?: KeepAliveSetting;
} | { error: string } {
  const noWorkspace = tokens.some((t) => t.toLowerCase() === '--no-workspace');
  const workspace = remote !== undefined || !noWorkspace;
  const offline = tokens.some((t) => t.toLowerCase() === '--offline');
  const browser = tokens.every((t) => t.toLowerCase() !== '--no-browser');
  const mcp = tokens.every((t) => t.toLowerCase() !== '--no-mcp');
  const memory = tokens.every((t) => t.toLowerCase() !== '--no-memory');
  const noAutoApprove = tokens.some((t) => t.toLowerCase() === '--no-auto-approve');
  const requestedAutoApprove = tokens.some((t) => t === '-y' || t === '--yes');
  const autoApprove = supportsHarnessAutoApprove(name) && !noAutoApprove;
  // The supported-harness check comes first: adding -w would not make -y valid for a harness with no
  // gate detector, so pointing at -w would misdirect — the harness choice is the real blocker.
  if (requestedAutoApprove && !noAutoApprove && !supportsHarnessAutoApprove(name)) {
    return { error: `-y/--yes is only supported for the ${describeAutoApproveHarnesses()} harnesses.` };
  }
  const noAutoResume = tokens.some((t) => t.toLowerCase() === '--no-auto-resume');
  const requestedAutoResume = tokens.some((t) => t.toLowerCase() === '--auto-resume');
  const autoResume = supportsHarnessAutoResume(name) && !noAutoResume;
  if (requestedAutoResume && !noAutoResume && !supportsHarnessAutoResume(name)) {
    return { error: `--auto-resume is only supported for the ${describeAutoResumeHarnesses()} harnesses.` };
  }
  const model = findFlagValue(tokens, '--model');
  if (model !== undefined && typeof model !== 'string') return model;
  const effort = findFlagValue(tokens, '--effort');
  if (effort !== undefined && typeof effort !== 'string') return effort;
  const keepAlive = readKeepAliveFlag(tokens);
  if (keepAlive !== undefined && 'error' in keepAlive) return keepAlive;
  const asIndex = tokens.findIndex((t) => t.toLowerCase() === 'as');
  if (asIndex === -1) return { workspace, offline, autoApprove, browser, autoResume, mcp, memory, model, effort, keepAlive };
  const label = tokens[asIndex + 1];
  if (!label) return { error: usage(`harness <${HARNESS_NAMES.join('|')}> as <label>.`) };
  return { workspace, offline, autoApprove, browser, autoResume, mcp, memory, model, effort, label, keepAlive };
}

// The `harness --role <name>` form, found by flag scan anywhere in the post-group scan tokens.
// Naming a known harness beside `--role`, or `--model`/`--effort` beside it, is the one role
// usage error — as is `--role` with no value, or an `as` with no label token following it. A
// harness name used only as the `as` label or as the role name itself is not a conflict; the
// saved `on` operand never reaches this scan (it is
// blanked) and the group clause has already been removed. Returns undefined when `--role` is absent.
function parseRoleLaunch(
  tokens: string[],
  remote: RemoteAddress | undefined,
  group: string | undefined,
  prompt: string | undefined,
): HarnessParsed | undefined {
  const roleUsage = usage('harness --role <name> [options].');
  const index = tokens.findIndex((t) => t.toLowerCase() === '--role');
  if (index === -1) return undefined;
  const role = tokens[index + 1];
  if (!role) return { error: roleUsage };
  const rest = [...tokens.slice(0, index), ...tokens.slice(index + 2)];
  if (rest.some((t) => t.toLowerCase() === '--model' || t.toLowerCase() === '--effort')) return { error: roleUsage };
  const asIndex = rest.findIndex((t) => t.toLowerCase() === 'as');
  const labelIndex = asIndex === -1 ? -1 : asIndex + 1;
  const label = rest[labelIndex];
  if (asIndex !== -1 && !label) return { error: roleUsage };
  if (rest.some((t, position) => position !== labelIndex && HARNESS_NAMES.includes(t.toLowerCase()))) {
    return { error: roleUsage };
  }
  const keepAlive = readKeepAliveFlag(rest);
  if (keepAlive !== undefined && 'error' in keepAlive) return keepAlive;
  return { role, tokens: rest, remote, ...(group !== undefined && { group }), prompt };
}

// The `harness <subcommand> <label>` forms, which target an existing harness tab instead of
// launching one. The two share a shape, so they parse through one branch — keeping
// `parseHarnessCommand`'s own branching under the complexity limit and the usage string singular.
// Returns undefined when the first token is not one of them.
function parseLabelSubcommand(tokens: string[]): HarnessParsed | undefined {
  const subcommand = tokens[0].toLowerCase();
  if (subcommand !== 'capture' && subcommand !== 'transcript') return undefined;
  const label = tokens[1];
  if (!label) return { error: usage(`harness ${subcommand} <name>.`) };
  return subcommand === 'capture' ? { capture: true, label } : { transcript: true, label };
}

/**
 * Parse a `harness <name> [as <label>] [on <address>] [-w|--workspace] [--offline] [-y|--yes]
 * [-b|--browser|--no-browser] [--no-mcp] [--no-memory] [--model <name>] [--effort <level>] [--keep-alive <minutes>] [--keep-alive-limit <minutes>]` command, validating the harness name against
 * the known set.
 * `on <address>` runs the harness on another host over one ssh session and implies `-w`, since the
 * remote server does nothing but workspaced launches (see `product/specs/remote-server.md`).
 * `as <label>`
 * gives the new tab a custom label instead of the harness name (still de-duplicated against
 * existing tab labels). `--offline` adds a network-deny rule to the tab's sandbox profile (only
 * meaningful alongside `-w`/`--workspace`). `-y`/`--yes` auto-approves the harness's own permission
 * prompts; it is supported for every harness with a permission-gate detector (a hard error otherwise) and works with or without `-w`/`--workspace` —
 * without a workspace, the new tab's terminal shows a security warning since prompts are then
 * approved unattended against the real working directory, with no sandbox.
 * Every harness gets a headless Chromium by default, with the two variables a sandboxed AI drives it
 * through injected (see `product/specs/harness.md`). `-b`/`--browser` confirms that default and
 * `--no-browser` opts out, winning if both are present — the same shape as `--no-workspace` and
 * `--no-auto-approve`. It applies to every harness, with or without a workspace, and is deliberately
 * not turned off by `--offline`: both apply, and the offline profile then denies the harness the
 * network route to its own browser.
 * `--no-mcp` opts out of the per-launch MCP server config, winning if both it and any positive form were
 * present. Like the browser it is not turned off by `--offline` here: the effective-MCP rule is applied
 * at spawn.
 * `--no-memory` opts out of the per-launch memory store id the same way and never changes `mcp`; memory
 * is only ever on alongside MCP.
 * `--model <name>` selects a model, validated by the caller against the harness's catalog.
 * `--effort <level>` selects an effort level, passed through verbatim with no validation.
 * `--keep-alive <minutes>` sets the keep-alive interval in whole minutes, 1 or more, read
 * digits-only (so `5m`, `1e2`, and `+5` are bad values) in the harness-name and `--role` forms
 * alike; a bad value is refused with `--keep-alive must be a whole number of minutes, 1 or more.`
 * and a missing value gets `Usage: harness <claude|opencode|codex> --keep-alive <value>.`
 * `--keep-alive-limit <minutes>` sets the keep-alive limit in whole minutes, 1 or more, read
 * digits-only in both forms alike; with no limit keep-alive is unlimited. A bad value is refused
 * with `--keep-alive-limit must be a whole number of minutes, 1 or more.`, a limit with no
 * interval with `--keep-alive-limit requires --keep-alive.`, a limit shorter than the interval
 * with `--keep-alive-limit must be at least the --keep-alive interval.`, and a missing value gets
 * `Usage: harness <claude|opencode|codex> --keep-alive-limit <value>.`
 * `--auto-resume` confirms the default that a recognized subscription-limit screen schedules its own
 * resume for, and `--no-auto-resume` opts out, winning if both are present; it is supported for every
 * harness with a limit-screen detector (a hard error otherwise).
 * `harness --role <name> [options]` stands in place of the harness name: the remaining clauses are
 * carried as scan tokens and each role entry's launch is built from them per harness, so the
 * per-harness flag-support checks are deferred to attempt construction.
 * A trailing `with <prompt>` clause (after all options) carries free-text to inject into the new
 * harness once it is running; everything after the standalone `with` token to end of line is the
 * prompt, with internal spaces preserved verbatim. A `with` with no following text is a usage error.
 * `harness capture <name>` and `harness transcript <name>` are the other forms: `<name>` targets an
 * existing harness tab by label (neither keyword can collide with a harness name — neither is a
 * HARNESS_COMMANDS key).
 */
export function parseHarnessCommand(input: string): HarnessParsed {
  const rest = input.replace(/^harness\b\s*/i, '').trim();
  if (!rest) return { error: usage(`harness <${HARNESS_NAMES.join('|')}> [as <label>] [-w] [-y].`) };
  const clause = splitWithClause(rest);
  if ('error' in clause) return clause;
  const { left, prompt } = clause;
  const tokens = left.split(/\s+/);
  const remote = findRemoteClause(tokens);
  if (remote !== undefined && 'error' in remote) return remote;
  const scan = withoutOnOperand(tokens);
  const subcommand = parseLabelSubcommand(scan);
  if (subcommand) return subcommand;
  const groupClause = findGroupClause(scan);
  if ('error' in groupClause) return groupClause;
  const roleLaunch = parseRoleLaunch(groupClause.tokens, remote, groupClause.group, prompt);
  if (roleLaunch) return roleLaunch;
  const name = groupClause.tokens[0].toLowerCase();
  if (HARNESS_COMMANDS[name] === undefined) {
    return { error: `Unknown harness "${name}". Choose from: ${HARNESS_NAMES.join(', ')}.` };
  }
  const flags = parseHarnessFlags(groupClause.tokens.slice(1), name, remote);
  if ('error' in flags) return flags;
  return { name, ...flags, remote, ...(groupClause.group !== undefined && { group: groupClause.group }), prompt };
}
