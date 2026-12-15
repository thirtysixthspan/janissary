import { describe, it, expect, vi } from 'vitest';
import {
  detectPermissionGate, HarnessAutoApprover, autoApproveWithoutWorkspaceWarning, supportsHarnessAutoApprove,
  autoApproveHarnessNames, describeAutoApproveHarnesses,
} from './auto-approve.js';
import type { ScreenCapture } from './screen.js';

// The five claude gate variants captured live (see the plan's Ground truth section).
const BASH_IN_PROJECT = [
  ' Bash command',
  '',
  '   touch /Users/ashmorgan/dev/janissary/gate-probe.txt',
  '   Create a probe file to test the permission gate',
  '',
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. Yes, and always allow access to janissary/ from this project',
  '   3. No',
  '',
  ' Esc to cancel · Tab to amend · ctrl+e to explain',
].join('\n');

const BASH_OUT_OF_PROJECT = [
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. Yes, and always allow access to ashmorgan/ from this project',
  '   3. No',
  '',
  ' Esc to cancel · Tab to amend · ctrl+e to explain',
].join('\n');

const FETCH = [
  ' Fetch',
  '',
  '   url: "https://example.com", prompt: "What is the title of this page?"',
  '   Claude wants to fetch content from example.com',
  '',
  ' Do you want to allow Claude to fetch this content?',
  ' ❯ 1. Yes',
  "   2. Yes, and don't ask again for example.com",
  '   3. No, and tell Claude what to do differently (esc)',
].join('\n');

const SUBAGENT_TWO_OPTION = [
  ' Bash command · from the general-purpose agent',
  '',
  '   for f in security link-scout summarizer algorithm; do echo "== $f =="; done',
  '   Run shell command',
  '',
  ' Contains simple_expansion',
  '',
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. No',
  '',
  ' Esc to cancel · Tab to amend · ctrl+e to explain',
].join('\n');

const MCP_TOOL = [
  ' Tool use',
  '',
  "   claude.ai Google Calendar - Returns the calendars on the user's calendar list. (MCP)",
  '   Returns the calendars this user has access to (their calendar list)…',
  '',
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2.Yes, and don\'t ask again for claude.ai Google Calendar - … commands in /Users/ashmorgan/dev/janissary',
  '   3. No',
  '',
  ' Esc to cancel · Tab to amend',
].join('\n');

// A gate with claude's task panel pinned below it — the options are pushed well above the bottom
// of the capture, which used to defeat the last-10-lines window (the reported failure).
const GATE_WITH_TASK_LIST = [
  ' Bash command',
  '',
  String.raw`   for f in src/types.ts src/bus.ts; do n=$(grep -cve "^\s*$" "$f"); echo "$n $f"; done`,
  '   Check line counts of touched files against 200-line limit',
  '',
  ' Contains simple_expansion',
  '',
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. No',
  '',
  ' Esc to cancel · Tab to amend · ctrl+e to explain',
  '',
  '  9 tasks (8 done, 1 in progress, 0 open)',
  '  ◼ Run check-diff, fix issues, update spec, promote plan, open PR',
  '  ✔ Server: types.ts, bus.ts, protocol.ts wiring',
  '  ✔ Server: reserved-file loader + profiles.ts re-export',
  '  ✔ Server: cdp-window-resize.ts + window-resizer.ts (new modules)',
  '  ✔ Server: main.ts wiring + controller/events.ts + index.ts broadcast',
  '   … +4 completed',
].join('\n');

// A plain three-option bash gate — no task panel, no extra chrome. Structurally the common case;
// kept as a fixture because it was reported failing in the field (see the harness spec).
const BASH_TEMP_CLEANUP = [
  ' Bash command',
  '',
  '   rm -f ./temp/pr-body.md',
  '   Clean up scratch PR body file',
  '',
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. Yes, and always allow access to temp/ from this project',
  '   3. No',
  '',
  ' Esc to cancel · Tab to amend · ctrl+e to explain',
].join('\n');

// A four-option gate: two "Yes, and …" options push `No` down to option 4.
const REQUIRES_APPROVAL_FOUR_OPTION = [
  ' This command requires approval',
  '',
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. Yes, and don’t ask again for: python3 -',
  '   3. Yes, and switch to auto mode · auto mode handles these prompts for you',
  '   4. No',
  '',
  ' Esc to cancel · Tab to amend',
].join('\n');

// A four-option read gate: "allow reading from …" plus "switch to auto mode" push `No` to option 4.
const READ_FOUR_OPTION = [
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. Yes, allow reading from dev/ from this project',
  '   3. Yes, and switch to auto mode · auto mode handles these prompts for you',
  '   4. No',
  '',
  ' Esc to cancel · Tab to amend',
].join('\n');

// A subagent bash gate on a narrow screen: a "Tip:" header, the command inside a dashed box with
// `│`-prefixed lines, an unverifiable-variable warning, and the "switch to auto mode" option
// wrapped onto a second line before `3. No`.
const SUBAGENT_AUTO_MODE_TIP = [
  '─────────────────────────────────────────────────────────────────',
  ' Bash command · from the general-purpose agent',
  ' Tip: auto mode handles these prompts for you — choose "switch',
  ' to auto mode" below',
  ' Run shell command',
  '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
  ' │ git checkout master && git pull origin master 2>&1 | tail -5',
  ' │ && ./scripts/run.mjs check-malicious-package --audit',
  ' │ ./package-lock.json 2>&1 | tail -5; echo exit=$?',
  '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
  " A variable in this command can't be checked before it runs",
  '',
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. Yes, and switch to auto mode · auto mode handles these',
  '      prompts for you',
  '   3. No',
  '',
].join('\n');

// The same subagent gate clipped at the right edge of the screen: the auto-mode option, the `No`
// option, and the footer's background-agent hint are cut off mid-word.
const SUBAGENT_AUTO_MODE_CLIPPED = [
  '──────────────────────────────────────────────────────────────────────────',
  ' Bash command · from the general-purpose agent',
  ' Tip: auto mode handles these prompts for you — choose "switch to auto',
  ' mode" below',
  ' Run shell command',
  '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
  ' │ $janissary/scripts/run.mjs pr-create-pr thirtysixthspan/janissary',
  ' │ docs/profiles-gaps "docs(profiles): document list output, usage lines,',
  ' │ symlink handling, and launch failures" ./temp/pr-body.md 2>&1 &&',
  ' │ $janissary/scripts/run.mjs pr-check-mergeable docs/profiles-gaps',
  ' │ thirtysixthspan/janissary 2>&1',
  '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
  " A variable in this command can't be checked before it runs",
  '',
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. Yes, and switch to auto mode · auto mode handles these prompts for',
  '   3. Nou',
  '',
  ' Esc to cancel · Tab to amend · ctrl+x ctrl+k twice to stop background ag',
].join('\n');

// The subagent gate with background agents running: the auto-mode option wraps its "for you" onto
// a second line, and the footer's background-agent hint is truncated with an ellipsis.
const SUBAGENT_AUTO_MODE_WRAPPED_TRUNCATED = [
  '─────────────────────────────────────────────────────────────────────',
  ' Bash command · from the general-purpose agent',
  ' Tip: auto mode handles these prompts for you — choose "switch to',
  ' auto mode" below',
  ' Run checks and promote plan to complete',
  '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
  ' │ $janissary/scripts/run.mjs check-diff && mv',
  ' │ ./product/plans/ready/connections-list-short-column-headings.md .',
  ' │ /product/plans/complete/connections-list-short-column-headings.md',
  '╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌',
  " A variable in this command can't be checked before it runs",
  '',
  ' Do you want to proceed?',
  ' ❯ 1. Yes',
  '   2. Yes, and switch to auto mode · auto mode handles these prompts',
  '      for you',
  '   3. No',
  '',
  ' Esc to cancel · Tab to amend · ctrl+x ctrl+k twice to stop backgro…',
].join('\n');

const ALL_GATES = {
  BASH_IN_PROJECT, BASH_OUT_OF_PROJECT, FETCH, SUBAGENT_TWO_OPTION, MCP_TOOL, GATE_WITH_TASK_LIST, BASH_TEMP_CLEANUP,
  REQUIRES_APPROVAL_FOUR_OPTION, READ_FOUR_OPTION, SUBAGENT_AUTO_MODE_TIP, SUBAGENT_AUTO_MODE_CLIPPED,
  SUBAGENT_AUTO_MODE_WRAPPED_TRUNCATED,
};

// A codex command-execution overlay: distinct title and `›` selection glyph from claude's gates.
const CODEX_GATE = [
  ' Would you like to run the following command?',
  '',
  '   npm test',
  '',
  ' › 1. Yes, proceed',
  '   2. No, provide feedback',
  '',
  ' Press Enter to confirm · Esc to cancel',
].join('\n');

// An opencode permission prompt: a bordered panel with a horizontal option row, no numbered list.
const OPENCODE_GATE = [
  '  ┃  △ Permission required',
  '  ┃    ← Access external directory /tmp/outside',
  '  ┃',
  '  ┃   Allow once   Allow always   Reject                              ⇆ select  enter confirm',
].join('\n');

// Opencode's built-in Web Search provider question: a numbered panel closed by a submit footer.
const OPENCODE_WEB_SEARCH = [
  '  ┃  Web Search',
  '  ┃',
  '  ┃  Allow OpenCode to search the web for up-to-date information?',
  '  ┃',
  '  ┃  1. Allow search via Exa, Firecrawl, Parallel, Tavily, TinyFish',
  '  ┃  2. Choose another provider',
  '  ┃  3. Disable web search',
  '  ┃',
  '  ┃  ↑↓ select  enter submit  esc dismiss',
].join('\n');

function capture(text: string): ScreenCapture {
  return { text, capturedAt: Date.now() };
}

describe('detectPermissionGate — claude', () => {
  for (const [name, text] of Object.entries(ALL_GATES)) {
    it(`matches the ${name} gate`, () => {
      expect(detectPermissionGate(text, 'claude')).toBe(true);
    });
  }

  it('does not match ordinary output', () => {
    expect(detectPermissionGate('just some normal harness output\nnothing to approve here', 'claude')).toBe(false);
  });

  it('does not match a resolved prompt (menu gone)', () => {
    const resolved = [' Do you want to proceed?', '', ' Running…', '   touch gate-probe.txt'].join('\n');
    expect(detectPermissionGate(resolved, 'claude')).toBe(false);
  });

  it('does not match a menu whose later options are all Yes', () => {
    const noNo = [' Do you want to proceed?', ' ❯ 1. Yes', '   2. Yes, and don’t ask again', '   4. Yes, and switch to auto mode'].join('\n');
    expect(detectPermissionGate(noNo, 'claude')).toBe(false);
  });

  it('does not count a `1. No` line as the No option', () => {
    const firstNo = [' Do you want to proceed?', ' ❯ 1. Yes', '   1. No'].join('\n');
    expect(detectPermissionGate(firstNo, 'claude')).toBe(false);
  });

  it('does not match y/n-looking prose', () => {
    expect(detectPermissionGate('The answer is yes. Type y to continue or n to abort.', 'claude')).toBe(false);
  });

  it('does not match a gate-shaped block that has scrolled above claude’s live input caret', () => {
    // The old gate is in scrollback; claude sits back at its own prompt (the `❯` input caret) below.
    const quoted = [BASH_IN_PROJECT, '', '', ' ❯ now working on something else', '', ' ? for shortcuts'].join('\n');
    expect(detectPermissionGate(quoted, 'claude')).toBe(false);
  });

  it('matches a live gate below gate-shaped text that was superseded by a `❯` prompt line', () => {
    const screen = [BASH_IN_PROJECT, '', ' ❯ execute ./ai/tasks/work-an-issue.md', '', SUBAGENT_AUTO_MODE_TIP].join('\n');
    expect(detectPermissionGate(screen, 'claude')).toBe(true);
  });

  it('matches the clipped subagent gate below a quoted copy of it and a `❯` prompt line', () => {
    const screen = [SUBAGENT_AUTO_MODE_CLIPPED, '', ' ❯ execute ./ai/tasks/work-an-issue.md', '', SUBAGENT_AUTO_MODE_CLIPPED].join('\n');
    expect(detectPermissionGate(screen, 'claude')).toBe(true);
  });

  it('matches the wrapped, truncated subagent gate below a quoted copy of it and a `❯` prompt line', () => {
    const screen = [
      SUBAGENT_AUTO_MODE_WRAPPED_TRUNCATED, '', ' ❯ execute ./ai/tasks/work-an-issue.md', '', SUBAGENT_AUTO_MODE_WRAPPED_TRUNCATED,
    ].join('\n');
    expect(detectPermissionGate(screen, 'claude')).toBe(true);
  });

  it('still matches a gate followed by passive chrome (status lines, no input caret)', () => {
    const withChrome = [BASH_TEMP_CLEANUP, '', ' ? for shortcuts', '   Context left until auto-compact: 23%'].join('\n');
    expect(detectPermissionGate(withChrome, 'claude')).toBe(true);
  });
});

describe('detectPermissionGate — codex', () => {
  it('matches a codex overlay routed to the codex matcher', () => {
    expect(detectPermissionGate(CODEX_GATE, 'codex')).toBe(true);
  });

  it('does not match a codex overlay against claude', () => {
    expect(detectPermissionGate(CODEX_GATE, 'claude')).toBe(false);
  });

  it('does not match a claude-shaped gate against codex', () => {
    expect(detectPermissionGate(BASH_IN_PROJECT, 'codex')).toBe(false);
  });
});

describe('detectPermissionGate — opencode', () => {
  it('matches an opencode permission prompt routed to the opencode matcher', () => {
    expect(detectPermissionGate(OPENCODE_GATE, 'opencode')).toBe(true);
  });

  it('does not match claude- or codex-shaped gates against opencode', () => {
    expect(detectPermissionGate(BASH_IN_PROJECT, 'opencode')).toBe(false);
    expect(detectPermissionGate(CODEX_GATE, 'opencode')).toBe(false);
  });

  it('does not match an opencode prompt against claude or codex', () => {
    expect(detectPermissionGate(OPENCODE_GATE, 'claude')).toBe(false);
    expect(detectPermissionGate(OPENCODE_GATE, 'codex')).toBe(false);
  });

  it('matches the opencode Web Search question for opencode only', () => {
    expect(detectPermissionGate(OPENCODE_WEB_SEARCH, 'opencode')).toBe(true);
    expect(detectPermissionGate(OPENCODE_WEB_SEARCH, 'claude')).toBe(false);
    expect(detectPermissionGate(OPENCODE_WEB_SEARCH, 'codex')).toBe(false);
  });
});

describe('detectPermissionGate — harnesses without a detector', () => {
  it('returns false for an unknown harness even on a recognized gate', () => {
    expect(detectPermissionGate(BASH_IN_PROJECT, 'gemini')).toBe(false);
  });
});

describe('HarnessAutoApprover', () => {
  function make() {
    const approve = vi.fn();
    const notify = vi.fn();
    const approver = new HarnessAutoApprover({ harnessName: 'claude', approve, notify });
    return { approver, approve, notify };
  }

  it('approves with a carriage return and notifies once on a gate, passing the capture', () => {
    const { approver, approve, notify } = make();
    const cap = capture(BASH_IN_PROJECT);
    approver.onCapture(cap);
    expect(approve).toHaveBeenCalledTimes(1);
    expect(approve).toHaveBeenCalledWith('\r');
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith('Auto-approved a permission prompt', cap);
  });

  it('approves the clipped subagent gate with a carriage return', () => {
    const { approver, approve } = make();
    approver.onCapture(capture(SUBAGENT_AUTO_MODE_CLIPPED));
    expect(approve).toHaveBeenCalledWith('\r');
  });

  it('approves the wrapped, truncated subagent gate with a carriage return', () => {
    const { approver, approve } = make();
    approver.onCapture(capture(SUBAGENT_AUTO_MODE_WRAPPED_TRUNCATED));
    expect(approve).toHaveBeenCalledWith('\r');
  });

  it('injects the codex table keystroke on a codex overlay', () => {
    const approve = vi.fn();
    const notify = vi.fn();
    const approver = new HarnessAutoApprover({ harnessName: 'codex', approve, notify });
    approver.onCapture(capture(CODEX_GATE));
    expect(approve).toHaveBeenCalledTimes(1);
    expect(approve).toHaveBeenCalledWith('\r');
    expect(notify).toHaveBeenCalledWith('Auto-approved a permission prompt', expect.anything());
  });

  it('injects the opencode table keystroke on an opencode permission prompt', () => {
    const approve = vi.fn();
    const notify = vi.fn();
    const approver = new HarnessAutoApprover({ harnessName: 'opencode', approve, notify });
    approver.onCapture(capture(OPENCODE_GATE));
    expect(approve).toHaveBeenCalledTimes(1);
    expect(approve).toHaveBeenCalledWith('\r');
    expect(notify).toHaveBeenCalledWith('Auto-approved a permission prompt', expect.anything());
  });

  it('injects the opencode table keystroke on the Web Search question', () => {
    const approve = vi.fn();
    const notify = vi.fn();
    const approver = new HarnessAutoApprover({ harnessName: 'opencode', approve, notify });
    approver.onCapture(capture(OPENCODE_WEB_SEARCH));
    expect(approve).toHaveBeenCalledTimes(1);
    expect(approve).toHaveBeenCalledWith('\r');
    expect(notify).toHaveBeenCalledWith('Auto-approved a permission prompt', expect.anything());
  });

  it('does not inject on a non-gate capture', () => {
    const { approver, approve, notify } = make();
    approver.onCapture(capture('nothing here'));
    expect(approve).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('suppresses re-injection once the identical gate outlasts three approvals, notifying once', () => {
    const { approver, approve, notify } = make();
    for (let i = 0; i < 5; i++) approver.onCapture(capture(BASH_IN_PROJECT));
    expect(approve).toHaveBeenCalledTimes(3);
    expect(notify).toHaveBeenCalledTimes(4);
    expect(notify).toHaveBeenLastCalledWith('Auto-approve could not clear the permission prompt; standing down', expect.anything());
  });

  it('passes the capture of the gate it could not clear to the stand-down notification', () => {
    const { approver, notify } = make();
    for (let i = 1; i <= 3; i++) approver.onCapture({ text: BASH_IN_PROJECT, capturedAt: i });
    const stuck = { text: BASH_IN_PROJECT, capturedAt: 4 };
    approver.onCapture(stuck);
    expect(notify).toHaveBeenLastCalledWith('Auto-approve could not clear the permission prompt; standing down', stuck);
  });

  // The same gate with a task panel pinned below it, whose in-progress line redraws between
  // captures. The panel is cosmetic chrome around the gate, not part of the gate itself.
  function withTaskPanel(gate: string, stage: string): string {
    return [gate, '', '  9 tasks (8 done, 1 in progress, 0 open)', `  ◼ ${stage}`].join('\n');
  }

  it('stands down on the same gate even when cosmetic chrome redraws around it', () => {
    const { approver, approve, notify } = make();
    for (const stage of ['Running checks', 'Updating spec', 'Opening PR', 'Merging']) {
      approver.onCapture(capture(withTaskPanel(BASH_IN_PROJECT, stage)));
    }
    expect(approve).toHaveBeenCalledTimes(3);
    expect(notify).toHaveBeenCalledTimes(4);
    expect(notify).toHaveBeenLastCalledWith('Auto-approve could not clear the permission prompt; standing down', expect.anything());
  });

  it('stands down on the same codex overlay when a spinner redraws around it', () => {
    const approve = vi.fn();
    const notify = vi.fn();
    const approver = new HarnessAutoApprover({ harnessName: 'codex', approve, notify });
    for (const frame of ['⠋', '⠙', '⠹', '⠸']) {
      approver.onCapture(capture(`${frame} working…\n${CODEX_GATE}`));
    }
    expect(approve).toHaveBeenCalledTimes(3);
    expect(notify).toHaveBeenCalledTimes(4);
    expect(notify).toHaveBeenLastCalledWith('Auto-approve could not clear the permission prompt; standing down', expect.anything());
  });

  it('approves again when the screen changes to a new gate', () => {
    const { approver, approve } = make();
    approver.onCapture(capture(BASH_IN_PROJECT));
    approver.onCapture(capture(FETCH));
    expect(approve).toHaveBeenCalledTimes(2);
  });

  it('resets after a non-gate capture so an identical earlier gate approves again', () => {
    const { approver, approve } = make();
    approver.onCapture(capture(BASH_IN_PROJECT));
    approver.onCapture(capture('back to normal output'));
    approver.onCapture(capture(BASH_IN_PROJECT));
    expect(approve).toHaveBeenCalledTimes(2);
  });

  it('reports isStuck only once the stuck-notification path fires, and false again after clearing', () => {
    const { approver } = make();
    expect(approver.isStuck).toBe(false);
    for (let i = 0; i < 3; i++) approver.onCapture(capture(BASH_IN_PROJECT));
    expect(approver.isStuck).toBe(false);
    approver.onCapture(capture(BASH_IN_PROJECT));
    expect(approver.isStuck).toBe(true);
    approver.onCapture(capture('back to normal output'));
    expect(approver.isStuck).toBe(false);
  });
});

describe('supportsHarnessAutoApprove', () => {
  it('accepts claude, codex, and opencode, rejects unknown harnesses', () => {
    expect(supportsHarnessAutoApprove('claude')).toBe(true);
    expect(supportsHarnessAutoApprove('codex')).toBe(true);
    expect(supportsHarnessAutoApprove('opencode')).toBe(true);
    expect(supportsHarnessAutoApprove('gemini')).toBe(false);
  });
});

describe('autoApproveHarnessNames', () => {
  it('lists the harnesses with a gate detector, in catalog order', () => {
    expect(autoApproveHarnessNames()).toEqual(['claude', 'opencode', 'codex']);
  });
});

describe('describeAutoApproveHarnesses', () => {
  it('names the auto-approve harnesses as prose', () => {
    expect(describeAutoApproveHarnesses()).toBe('claude, opencode, and codex');
  });
});

describe('autoApproveWithoutWorkspaceWarning', () => {
  it('returns the warning text when auto-approve is on', () => {
    expect(autoApproveWithoutWorkspaceWarning(true)).toBe(
      'auto-approve is on without a workspace: prompts are approved unattended against your real files, with no sandbox confining the harness',
    );
  });

  it('returns undefined when auto-approve is off', () => {
    expect(autoApproveWithoutWorkspaceWarning(false)).toBeUndefined();
  });
});
