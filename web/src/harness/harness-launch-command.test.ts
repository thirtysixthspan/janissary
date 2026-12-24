import { describe, it, expect } from 'vitest';
import { buildHarnessLaunchCommand, type HarnessLaunchFields } from './harness-launch-command';

function fields(overrides: Partial<HarnessLaunchFields> = {}): HarnessLaunchFields {
  return {
    name: 'claude', role: '', label: '', workspace: true, offline: false, browser: true, mcp: true, memory: true,
    autoApprove: true, autoResume: true, keepAlive: '', keepAliveLimit: '', model: '', effort: '', ...overrides,
  };
}

describe('buildHarnessLaunchCommand', () => {
  it('builds a bare `harness <name>` when no flags are set', () => {
    expect(buildHarnessLaunchCommand(fields())).toBe('harness claude');
  });

  it('adds `as <label>` for a non-empty label', () => {
    expect(buildHarnessLaunchCommand(fields({ label: 'quality' }))).toBe('harness claude as quality');
  });

  it('omits `as` for a blank/whitespace label', () => {
    expect(buildHarnessLaunchCommand(fields({ label: ' '.repeat(3) }))).toBe('harness claude');
  });

  it('adds --no-workspace when workspace is disabled', () => {
    expect(buildHarnessLaunchCommand(fields({ workspace: false }))).toBe('harness claude --no-workspace');
  });

  it('adds --offline for offline', () => {
    expect(buildHarnessLaunchCommand(fields({ offline: true }))).toBe('harness claude --offline');
  });

  it('adds --no-auto-approve when autoApprove is disabled', () => {
    expect(buildHarnessLaunchCommand(fields({ autoApprove: false }))).toBe('harness claude --no-auto-approve');
  });

  it('adds --no-auto-resume when autoResume is disabled', () => {
    expect(buildHarnessLaunchCommand(fields({ autoResume: false }))).toBe('harness claude --no-auto-resume');
  });

  it('appends nothing for auto-resume when it is on, since that is the default', () => {
    expect(buildHarnessLaunchCommand(fields({ autoResume: true }))).toBe('harness claude');
  });

  it('adds --no-browser when the e2e browser is off', () => {
    expect(buildHarnessLaunchCommand(fields({ browser: false }))).toBe('harness claude --no-browser');
  });

  it('appends nothing for the e2e browser when it is on, since that is the default', () => {
    expect(buildHarnessLaunchCommand(fields({ browser: true }))).toBe('harness claude');
  });

  it('adds --no-mcp when the MCP server is disabled', () => {
    expect(buildHarnessLaunchCommand(fields({ mcp: false }))).toBe('harness claude --no-mcp');
  });

  it('appends nothing for the MCP server when it is on, since that is the default', () => {
    expect(buildHarnessLaunchCommand(fields({ mcp: true }))).toBe('harness claude');
  });

  it('appends no redundant --no-mcp for an offline launch', () => {
    expect(buildHarnessLaunchCommand(fields({ mcp: false, offline: true }))).toBe('harness claude --offline');
  });

  it('adds --no-memory when MCP is on and memory is off', () => {
    expect(buildHarnessLaunchCommand(fields({ memory: false }))).toBe('harness claude --no-memory');
  });

  it('adds no --no-memory when MCP is off', () => {
    expect(buildHarnessLaunchCommand(fields({ mcp: false, memory: false }))).toBe('harness claude --no-mcp');
  });

  it('adds no --no-memory for an offline launch', () => {
    expect(buildHarnessLaunchCommand(fields({ offline: true, mcp: false, memory: false }))).toBe('harness claude --offline');
  });

  it('adds --model with the value verbatim (not quoted, so it round-trips through the parser)', () => {
    expect(buildHarnessLaunchCommand(fields({ name: 'opencode', model: 'opencode-go/glm-5.2' }))).toBe('harness opencode --model opencode-go/glm-5.2');
  });

  it('adds --effort with the trimmed value', () => {
    expect(buildHarnessLaunchCommand(fields({ effort: ' high ' }))).toBe('harness claude --effort high');
  });

  it('assembles every flag in a fixed order', () => {
    const command = buildHarnessLaunchCommand(fields({
      name: 'claude', label: 'quality', workspace: true, offline: true, browser: false,
      autoApprove: true, autoResume: true, model: '', effort: 'high',
    }));
    expect(command).toBe('harness claude as quality --offline --no-browser --effort high');
  });

  it('combines every opt-out in the fixed flag order', () => {
    expect(buildHarnessLaunchCommand(fields({
      workspace: false, browser: false, autoApprove: false, autoResume: false,
    }))).toBe('harness claude --no-workspace --no-browser --no-auto-approve --no-auto-resume');
  });

  it('builds a bare `harness --role <name>` for a chosen role', () => {
    expect(buildHarnessLaunchCommand(fields({ role: 'planning' }))).toBe('harness --role planning');
  });

  it('builds a role command with its label clause and opt-out toggles in the fixed order', () => {
    expect(buildHarnessLaunchCommand(fields({
      role: 'planning', label: 'quality', workspace: false, browser: false,
      autoApprove: false, autoResume: false,
    }))).toBe('harness --role planning as quality --no-workspace --no-browser --no-auto-approve --no-auto-resume');
  });

  it('omits the harness name, --model, and --effort for a role even when those fields are set', () => {
    expect(buildHarnessLaunchCommand(fields({
      role: 'planning', name: 'opencode', model: 'opencode-go/glm-5.2', effort: 'high',
    }))).toBe('harness --role planning');
  });

  it('adds nothing for blank or whitespace-only keep-alive fields', () => {
    expect(buildHarnessLaunchCommand(fields({ keepAlive: '  ', keepAliveLimit: ' ' }))).toBe('harness claude');
  });

  it('adds --keep-alive alone for a filled interval', () => {
    expect(buildHarnessLaunchCommand(fields({ keepAlive: '5' }))).toBe('harness claude --keep-alive 5');
  });

  it('emits padded keep-alive values trimmed, before --model and --effort', () => {
    expect(buildHarnessLaunchCommand(fields({
      keepAlive: ' 5 ', keepAliveLimit: ' 20 ', model: 'sonnet', effort: 'high',
    }))).toBe('harness claude --keep-alive 5 --keep-alive-limit 20 --model sonnet --effort high');
  });

  it('carries both keep-alive flags on a role command while omitting --model and --effort', () => {
    expect(buildHarnessLaunchCommand(fields({
      role: 'planning', keepAlive: '1', keepAliveLimit: '10', model: 'sonnet', effort: 'high',
    }))).toBe('harness --role planning --keep-alive 1 --keep-alive-limit 10');
  });

  it('emits no positive auto-approve or auto-resume flag for a role while both are checked', () => {
    expect(buildHarnessLaunchCommand(fields({ role: 'planning', autoApprove: true, autoResume: true })))
      .toBe('harness --role planning');
    expect(buildHarnessLaunchCommand(fields({ role: 'planning', autoApprove: false, autoResume: true })))
      .toBe('harness --role planning --no-auto-approve');
  });
});
