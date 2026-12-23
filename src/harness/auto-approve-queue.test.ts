import { describe, it, expect, vi } from 'vitest';
import { HarnessAutoApprover, AUTO_APPROVED_MESSAGE, AUTO_APPROVE_STUCK_MESSAGE } from './auto-approve.js';

// Prompts that several subagents raise at once. The harness shows them one at a time, each replacing
// the one just approved, so no capture between them is free of a gate. Within each harness the
// question, options, and footer are the same on every prompt; only the request differs.
const claudeGate = (command: string) => [
  '✻ Waiting for 5 background agents to finish',
  '',
  '─────────────────────────────────────────────────────────────────',
  ' Bash command · from the general-purpose agent',
  ' Run shell command',
  '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
  ` │ ${command}`,
  '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
  '',
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. No',
  '',
  ' Esc to cancel · Tab to amend',
].join('\n');

const codexGate = (command: string) => [
  ' Would you like to run the following command?',
  '',
  `   ${command}`,
  '',
  ' › 1. Yes, proceed',
  '   2. No, provide feedback',
  '',
  ' Press Enter to confirm · Esc to cancel',
].join('\n');

const COMMANDS = ['npm test', 'git fetch origin', 'ls product/specs', 'node scripts/a.mjs', 'wc -l src/main.ts'];

function make(harnessName: string) {
  const approve = vi.fn();
  const notify = vi.fn();
  return { approver: new HarnessAutoApprover({ harnessName, approve, notify }), approve, notify };
}

describe('HarnessAutoApprover on different prompts queued behind one another', () => {
  it.each([['claude', claudeGate], ['codex', codexGate]])('approves every %s prompt when only the command differs', (name, gate) => {
    const { approver, approve, notify } = make(name);
    for (const [capturedAt, command] of COMMANDS.entries()) approver.onCapture({ text: gate(command), capturedAt });
    expect(approve).toHaveBeenCalledTimes(5);
    expect(notify.mock.calls.map(([message]) => message as string)).toEqual(COMMANDS.map(() => AUTO_APPROVED_MESSAGE));
    expect(approver.isStuck).toBe(false);
  });

  it('gives the next prompt its own three approvals after standing down on the one before it', () => {
    const { approver, approve, notify } = make('claude');
    for (let capturedAt = 0; capturedAt < 4; capturedAt++) approver.onCapture({ text: claudeGate('npm test'), capturedAt });
    expect(notify).toHaveBeenLastCalledWith(AUTO_APPROVE_STUCK_MESSAGE, expect.objectContaining({ capturedAt: 3 }));
    approve.mockClear();

    for (let capturedAt = 4; capturedAt < 7; capturedAt++) approver.onCapture({ text: claudeGate('git fetch origin'), capturedAt });
    expect(approve).toHaveBeenCalledTimes(3);
    expect(approver.isStuck).toBe(false);
    approver.onCapture({ text: claudeGate('git fetch origin'), capturedAt: 7 });
    expect(approve).toHaveBeenCalledTimes(3);
    expect(approver.isStuck).toBe(true);
  });
});
