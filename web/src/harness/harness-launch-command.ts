// The dialog's field values, assembled into the equivalent `harness …` command.
export type HarnessLaunchFields = {
  name: string;
  // The chosen role's stored spelling, or empty for `(none)`: a role heads the command instead of
  // the harness name whenever it is non-empty.
  role: string;
  label: string;
  workspace: boolean;
  offline: boolean;
  autoApprove: boolean;
  // Scheduling a resume for a recognized subscription-limit screen, on by default for a harness
  // whose limit screen is recognized; unchecked submits the opt-out.
  autoResume: boolean;
  keepAlive: string;
  keepAliveLimit: string;
  // The e2e browser, on by default (`--no-browser` opts out): a headless browser for the tab and the
  // endpoint the harness drives it through. Every harness accepts it, so unlike auto-approve there
  // is no per-harness disabling.
  browser: boolean;
  mcp: boolean;
  // The `--no-memory` opt-out: on by default, and false whenever MCP is off.
  memory: boolean;
  model: string;
  effort: string;
};

// Assemble the `harness <name> …` command string from the dialog's field values, submitted through
// the normal `command` RPC so the server's existing parsing/validation/launch runs unchanged.
//
// Values are inserted verbatim, NOT shell-quoted: this string is re-parsed by the server's
// whitespace-splitting `parseHarnessCommand`, which does not unquote — so quoting a value would
// corrupt it (the quotes would become part of the token) rather than protect an embedded space.
// Model options come from a fixed catalog and effort levels are short tokens, so spaces do not
// arise for those in practice; a label with a space is the user's own freeform text.
export function buildHarnessLaunchCommand(fields: HarnessLaunchFields): string {
  const parts = fields.role ? ['harness', '--role', fields.role] : ['harness', fields.name];
  const label = fields.label.trim();
  if (label) parts.push('as', label);
  if (!fields.workspace) parts.push('--no-workspace');
  if (fields.offline) parts.push('--offline');
  if (!fields.browser) parts.push('--no-browser');
  if (!fields.mcp && !fields.offline) parts.push('--no-mcp');
  if (fields.mcp && !fields.offline && !fields.memory) parts.push('--no-memory');
  if (!fields.autoApprove) parts.push('--no-auto-approve');
  if (!fields.autoResume) parts.push('--no-auto-resume');
  appendKeepAlive(parts, fields);
  if (!fields.role && fields.model) parts.push('--model', fields.model);
  const effort = fields.effort.trim();
  if (!fields.role && effort) parts.push('--effort', effort);
  return parts.join(' ');
}

function appendKeepAlive(parts: string[], fields: HarnessLaunchFields): void {
  const keepAlive = fields.keepAlive.trim();
  if (keepAlive) parts.push('--keep-alive', keepAlive);
  const keepAliveLimit = fields.keepAliveLimit.trim();
  if (keepAliveLimit) parts.push('--keep-alive-limit', keepAliveLimit);
}
