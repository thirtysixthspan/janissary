import React, { useState } from 'react';
import { render, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { HarnessLaunchView } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';
import { HarnessLaunchDialog } from './HarnessLaunchDialog';
import type { HarnessLaunchFields } from './harness-launch-command';

const view: HarnessLaunchView = {
  names: ['claude', 'opencode', 'codex'],
  models: { claude: ['opus', 'sonnet'], opencode: ['opencode-go/glm-5.2'], codex: [] },
  autoApprove: ['claude', 'codex'],
  autoResume: ['opencode', 'codex'],
  roleEntries: [[{ harness: 'claude', model: 'sonnet' }]],
  launchableRoleNames: ['planning', 'implementation'],
};

function makeClient() {
  const send = vi.fn();
  return { client: { send } as unknown as JanusClient, send };
}

function DialogOwner({ launchView, client }: { launchView: HarnessLaunchView | null; client: JanusClient }) {
  const [remembered, onRemember] = useState<HarnessLaunchFields | null>(null);
  return launchView && <HarnessLaunchDialog view={launchView} client={client} remembered={remembered} onRemember={onRemember} />;
}

function renderDialog(launchView: HarnessLaunchView = view) {
  const { client, send } = makeClient();
  const utils = render(<DialogOwner launchView={launchView} client={client} />);
  return {
    ...utils, send,
    show: (nextView: HarnessLaunchView | null = view) => utils.rerender(<DialogOwner launchView={nextView} client={client} />),
  };
}
const modelList = (container: HTMLElement) => container.querySelector('.model-search-list');
const modelRows = (container: HTMLElement) =>
  [...container.querySelectorAll('.model-search-row:not(.model-search-muted)')];
const highlightedRow = (container: HTMLElement) => container.querySelector('.model-search-row.highlighted');

describe('HarnessLaunchDialog', () => {
  it('defaults workspace and supported auto-approve on', () => {
    const { getByLabelText } = renderDialog();
    expect((getByLabelText(/Workspace/) as HTMLInputElement).checked).toBe(true);
    expect((getByLabelText(/Auto-approve/) as HTMLInputElement).checked).toBe(true);
  });

  it('renders a harness option per delivered name', () => {
    const { getByLabelText } = renderDialog();
    const options = getByLabelText('Harness').querySelectorAll('option');
    expect([...options].map((o) => o.value)).toEqual(['claude', 'opencode', 'codex']);
  });

  it('enables Auto-approve for claude regardless of the Workspace toggle', () => {
    const { getByLabelText } = renderDialog();
    const auto = getByLabelText(/Auto-approve/) as HTMLInputElement;
    expect(auto.disabled).toBe(false);
    fireEvent.click(getByLabelText(/Workspace/));
    expect((getByLabelText(/Auto-approve/) as HTMLInputElement).disabled).toBe(false);
  });

  it('enables Auto-approve for codex regardless of the Workspace toggle', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'codex' } });
    expect((getByLabelText(/Auto-approve/) as HTMLInputElement).disabled).toBe(false);
    fireEvent.click(getByLabelText(/Workspace/));
    expect((getByLabelText(/Auto-approve/) as HTMLInputElement).disabled).toBe(false);
  });

  it('keeps Auto-approve checked when switching between claude and codex', () => {
    const { getByLabelText } = renderDialog();
    expect((getByLabelText(/Auto-approve/) as HTMLInputElement).checked).toBe(true);
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'codex' } });
    expect((getByLabelText(/Auto-approve/) as HTMLInputElement).checked).toBe(true);
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'claude' } });
    expect((getByLabelText(/Auto-approve/) as HTMLInputElement).checked).toBe(true);
  });

  it('clears and disables Auto-approve when switching to opencode', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.click(getByLabelText(/Workspace/));
    fireEvent.click(getByLabelText(/Auto-approve/));
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'opencode' } });
    const auto = getByLabelText(/Auto-approve/) as HTMLInputElement;
    expect(auto.disabled).toBe(true);
    expect(auto.checked).toBe(false);
  });

  it('renders the claude-and-codex auto-approve label', () => {
    const { getByText } = renderDialog();
    expect(getByText(/Auto-approve \(-y\) — claude and codex only/)).toBeTruthy();
  });

  it('offers Auto-approve for exactly the harnesses the delivered catalog lists', () => {
    const { getByLabelText, getByText } = renderDialog({ ...view, autoApprove: ['claude', 'opencode', 'codex'] });
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'opencode' } });
    const auto = getByLabelText(/Auto-approve/) as HTMLInputElement;
    expect(auto.disabled).toBe(false);
    expect(auto.checked).toBe(true);
    expect(getByText(/Auto-approve \(-y\) — claude, opencode, and codex only/)).toBeTruthy();
  });

  it('defaults Auto-approve off and disabled when the catalog lists no harness for it', () => {
    const { getByLabelText } = renderDialog({ ...view, autoApprove: [] });
    const auto = getByLabelText(/Auto-approve/) as HTMLInputElement;
    expect(auto.disabled).toBe(true);
    expect(auto.checked).toBe(false);
  });

  it('submits an explicit opt-out when codex auto-approve is unchecked', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'codex' } });
    fireEvent.click(getByLabelText(/Auto-approve/));
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command', params: { text: 'harness codex --no-auto-approve' },
    });
  });

  it('offers Auto-resume for exactly the harnesses the delivered catalog lists', () => {
    const { getByLabelText, getByText } = renderDialog();
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'codex' } });
    const resume = getByLabelText(/Auto-resume/) as HTMLInputElement;
    expect(resume.disabled).toBe(false);
    expect(resume.checked).toBe(true);
    expect(getByText(/Auto-resume \(--auto-resume\) — opencode and codex only/)).toBeTruthy();
  });

  it('offers Auto-resume for each harness the catalog lists, not only the first', () => {
    const { getByLabelText } = renderDialog();
    const select = getByLabelText('Harness');
    for (const name of view.autoResume) {
      fireEvent.change(select, { target: { value: name } });
      const resume = getByLabelText(/Auto-resume/) as HTMLInputElement;
      expect(resume.disabled).toBe(false);
      expect(resume.checked).toBe(true);
    }
  });

  it('disables and clears Auto-resume for a harness with no limit detector', () => {
    const { getByLabelText } = renderDialog({ ...view, autoResume: ['opencode', 'codex'] });
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'codex' } });
    fireEvent.click(getByLabelText(/Auto-resume/));
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'claude' } });
    const resume = getByLabelText(/Auto-resume/) as HTMLInputElement;
    expect(resume.disabled).toBe(true);
    expect(resume.checked).toBe(false);
  });

  it('defaults Auto-resume off and disabled when the catalog lists no harness for it', () => {
    const { getByLabelText } = renderDialog({ ...view, autoResume: [] });
    const resume = getByLabelText(/Auto-resume/) as HTMLInputElement;
    expect(resume.disabled).toBe(true);
    expect(resume.checked).toBe(false);
  });

  it('submits --no-auto-resume when a recognized harness has it unchecked', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'codex' } });
    fireEvent.click(getByLabelText(/Auto-resume/));
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command', params: { text: 'harness codex --no-auto-resume' },
    });
  });

  it('submits nothing extra for auto-resume while it is on, since that is the default', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'codex' } });
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, { method: 'command', params: { text: 'harness codex' } });
  });

  it('disables the Model input for a harness with an empty catalog (codex)', () => {
    const { getByLabelText } = renderDialog();
    const model = () => getByLabelText('Model') as HTMLInputElement;
    expect(model().disabled).toBe(false); // claude has models
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'codex' } });
    expect(model().disabled).toBe(true);
  });

  it('Create submits the composed command and closes the dialog', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.click(getByLabelText(/Workspace/));
    fireEvent.click(getByLabelText(/Auto-approve/));
    fireEvent.change(getByLabelText('Model'), { target: { value: 'sonnet' } });
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command',
      params: { text: 'harness claude --no-workspace --no-auto-approve --no-auto-resume --model sonnet' },
    });
    expect(send).toHaveBeenNthCalledWith(2, { method: 'closeHarnessLaunch', params: {} });
  });

  it('Cancel closes the dialog without submitting a command', () => {
    const { getByText, send } = renderDialog();
    fireEvent.click(getByText('Cancel'));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ method: 'closeHarnessLaunch', params: {} });
  });

  it('Escape closes the dialog without submitting a command', () => {
    const { send } = renderDialog();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(send).toHaveBeenCalledWith({ method: 'closeHarnessLaunch', params: {} });
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'command' }));
  });

  it('restores the previous selections when reopened within the run', () => {
    const dialog = renderDialog();
    fireEvent.click(dialog.getByLabelText(/Workspace/));
    fireEvent.change(dialog.getByLabelText('Harness'), { target: { value: 'opencode' } });
    dialog.show(null);

    dialog.show();
    expect((dialog.getByLabelText('Harness') as HTMLSelectElement).value).toBe('opencode');
    expect((dialog.getByLabelText(/Workspace/) as HTMLInputElement).checked).toBe(false);
  });

  it('does not focus the Create button on a fresh dialog with no remembered settings', () => {
    const { getByText } = renderDialog();
    expect(document.activeElement).not.toBe(getByText('Create'));
  });

  it('starts from defaults in a fresh owner after another owner was edited', () => {
    const first = renderDialog();
    fireEvent.click(first.getByLabelText(/Workspace/));
    first.unmount();

    const fresh = renderDialog();
    expect(fresh.getByLabelText(/Workspace/)).toBeChecked();
  });

  it('focuses the Create button when reopened with remembered settings', () => {
    const dialog = renderDialog();
    fireEvent.click(dialog.getByLabelText(/Workspace/));
    dialog.show(null);

    dialog.show();
    expect(document.activeElement).toBe(dialog.getByText('Create'));
  });

  it('Effort dropdown lists the five supported levels plus a default option', () => {
    const { getByLabelText } = renderDialog();
    const options = getByLabelText(/Effort/).querySelectorAll('option');
    expect([...options].map((o) => o.value)).toEqual(['', 'low', 'medium', 'high', 'xhigh', 'max']);
  });

  it('selecting an effort level includes --effort in the built command', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.change(getByLabelText(/Effort/), { target: { value: 'high' } });
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, { method: 'command', params: { text: 'harness claude --no-auto-resume --effort high' } });
  });

  it('disables Effort for opencode until a model is chosen', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'opencode' } });
    expect((getByLabelText(/Effort/) as HTMLSelectElement).disabled).toBe(true);
    fireEvent.change(getByLabelText('Model'), { target: { value: 'opencode-go/glm-5.2' } });
    expect((getByLabelText(/Effort/) as HTMLSelectElement).disabled).toBe(false);
  });

  it('builds an opencode launch carrying both --model and --effort once a model is chosen', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'opencode' } });
    fireEvent.change(getByLabelText('Model'), { target: { value: 'opencode-go/glm-5.2' } });
    fireEvent.change(getByLabelText(/Effort/), { target: { value: 'high' } });
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command', params: { text: 'harness opencode --no-auto-approve --model opencode-go/glm-5.2 --effort high' },
    });
  });

  it('clears an opencode effort when its model is cleared', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'opencode' } });
    fireEvent.change(getByLabelText('Model'), { target: { value: 'opencode-go/glm-5.2' } });
    fireEvent.change(getByLabelText(/Effort/), { target: { value: 'high' } });
    fireEvent.change(getByLabelText('Model'), { target: { value: '' } });
    const effort = getByLabelText(/Effort/) as HTMLSelectElement;
    expect(effort.disabled).toBe(true);
    expect(effort.value).toBe('');
  });

  it('clears the effort when switching to opencode with no model, and re-enables it for claude', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.change(getByLabelText(/Effort/), { target: { value: 'high' } });
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'opencode' } });
    expect((getByLabelText(/Effort/) as HTMLSelectElement).value).toBe('');
    fireEvent.change(getByLabelText('Harness'), { target: { value: 'claude' } });
    expect((getByLabelText(/Effort/) as HTMLSelectElement).disabled).toBe(false);
  });

  it('renders the E2E browser checkbox, defaulted on', () => {
    const { getByLabelText } = renderDialog();
    expect((getByLabelText(/E2E browser/) as HTMLInputElement).checked).toBe(true);
  });

  // Unlike auto-approve, every harness accepts the browser, so the control is never disabled.
  it('leaves the E2E browser checkbox enabled for every harness', () => {
    const { getByLabelText } = renderDialog();
    for (const name of ['claude', 'opencode', 'codex']) {
      fireEvent.change(getByLabelText('Harness'), { target: { value: name } });
      expect((getByLabelText(/E2E browser/) as HTMLInputElement).disabled).toBe(false);
    }
  });

  it('unchecking the E2E browser checkbox appends --no-browser to the built command', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.click(getByLabelText(/E2E browser/));
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, { method: 'command', params: { text: 'harness claude --no-browser --no-auto-resume' } });
  });

  it('remembers the E2E browser checkbox across reopen', () => {
    const dialog = renderDialog();
    fireEvent.click(dialog.getByLabelText(/E2E browser/));
    dialog.show(null);

    dialog.show();
    expect((dialog.getByLabelText(/E2E browser/) as HTMLInputElement).checked).toBe(false);
  });

  it('renders the MCP server checkbox, defaulted on', () => {
    const { getByLabelText } = renderDialog();
    expect((getByLabelText(/MCP server/) as HTMLInputElement).checked).toBe(true);
  });

  it('unchecking the MCP server checkbox appends --no-mcp to the built command', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.click(getByLabelText(/MCP server/));
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command', params: { text: 'harness claude --no-mcp --no-auto-resume' },
    });
  });

  it('checking Offline clears and disables the MCP server checkbox', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.click(getByLabelText(/Offline/));
    const mcp = getByLabelText(/MCP server/) as HTMLInputElement;
    expect(mcp.checked).toBe(false);
    expect(mcp.disabled).toBe(true);
  });

  it('unchecking Offline re-enables and rechecks the MCP server checkbox', () => {
    const { getByLabelText } = renderDialog();
    const offline = getByLabelText(/Offline/);
    fireEvent.click(offline);
    fireEvent.click(offline);
    const mcp = getByLabelText(/MCP server/) as HTMLInputElement;
    expect(mcp.disabled).toBe(false);
    expect(mcp.checked).toBe(true);
  });

  it('adds no --no-mcp to an offline command even when the MCP checkbox was cleared', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.click(getByLabelText(/MCP server/));
    fireEvent.click(getByLabelText(/Offline/));
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command', params: { text: 'harness claude --offline --no-auto-resume' },
    });
  });

  it('renders the Memory checkbox after MCP server with the check class, defaulted on', () => {
    const { getByLabelText } = renderDialog();
    const mcpLabel = getByLabelText(/MCP server/).closest('label')!;
    const memory = getByLabelText('Memory (--no-memory to disable)') as HTMLInputElement;
    expect(memory.checked).toBe(true);
    expect(memory.closest('label')!.classList.contains('harness-launch-check')).toBe(true);
    expect(mcpLabel.nextElementSibling).toBe(memory.closest('label'));
  });

  it('unchecking MCP server clears and disables Memory', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.click(getByLabelText(/MCP server/));
    const memory = getByLabelText(/Memory/) as HTMLInputElement;
    expect(memory.checked).toBe(false);
    expect(memory.disabled).toBe(true);
    expect(memory.closest('label')!.classList.contains('disabled')).toBe(true);
  });

  it('checking Offline clears and disables Memory', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.click(getByLabelText(/Offline/));
    const memory = getByLabelText(/Memory/) as HTMLInputElement;
    expect(memory.checked).toBe(false);
    expect(memory.disabled).toBe(true);
    expect(memory.closest('label')!.classList.contains('disabled')).toBe(true);
  });

  it('checking MCP server again re-checks Memory', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.click(getByLabelText(/MCP server/));
    fireEvent.click(getByLabelText(/MCP server/));
    const memory = getByLabelText(/Memory/) as HTMLInputElement;
    expect(memory.checked).toBe(true);
    expect(memory.disabled).toBe(false);
  });

  it('unchecking Offline re-checks Memory', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.click(getByLabelText(/Offline/));
    fireEvent.click(getByLabelText(/Offline/));
    const memory = getByLabelText(/Memory/) as HTMLInputElement;
    expect(memory.checked).toBe(true);
    expect(memory.disabled).toBe(false);
  });

  it('keeps Memory cleared and disabled while MCP stays off and another field changes', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.click(getByLabelText(/MCP server/));
    fireEvent.change(getByLabelText('Label'), { target: { value: 'quality' } });
    const memory = getByLabelText(/Memory/) as HTMLInputElement;
    expect(memory.checked).toBe(false);
    expect(memory.disabled).toBe(true);
  });

  it('unchecking Memory with MCP on adds --no-memory to the built command', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.click(getByLabelText(/Memory/));
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command', params: { text: 'harness claude --no-memory --no-auto-resume' },
    });
  });

  it('adds no --no-memory to an offline command after Memory was unchecked', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.click(getByLabelText(/Memory/));
    fireEvent.click(getByLabelText(/Offline/));
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command', params: { text: 'harness claude --offline --no-auto-resume' },
    });
  });

  it('places Memory directly after MCP server in the checkbox order', () => {
    const { container } = renderDialog();
    const boxes = [...container.querySelectorAll('input[type="checkbox"]')].map((box) => box.closest('label')!.textContent);
    const mcp = boxes.findIndex((text) => text?.includes('MCP server'));
    expect(boxes[mcp + 1]).toContain('Memory (--no-memory to disable)');
  });

  it('remembers an unchecked Memory checkbox across reopen', () => {
    const dialog = renderDialog();
    fireEvent.click(dialog.getByLabelText(/Memory/));
    dialog.show(null);

    dialog.show();
    expect((dialog.getByLabelText(/Memory/) as HTMLInputElement).checked).toBe(false);
  });

  it('builds no --model for blank or whitespace-only text', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, { method: 'command', params: { text: 'harness claude --no-auto-resume' } });
    send.mockClear();

    fireEvent.change(getByLabelText('Model'), { target: { value: ' '.repeat(3) } });
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, { method: 'command', params: { text: 'harness claude --no-auto-resume' } });
  });

  it('builds --model with the trimmed id when an exact id has surrounding spaces', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.change(getByLabelText('Model'), { target: { value: '  sonnet  ' } });
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command', params: { text: 'harness claude --no-auto-resume --model sonnet' },
    });
  });

  it('disables Create for partial text and never submits it on Return', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    const model = getByLabelText('Model');
    fireEvent.change(model, { target: { value: 'son' } });
    expect((getByText('Create') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(document, { key: 'Enter' });
    fireEvent.keyDown(model, { key: 'Escape' });
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'command' }));
  });

  it('Escape with the dropdown open closes only the list, and Escape with it closed cancels', () => {
    const { container, getByLabelText, send } = renderDialog();
    const model = getByLabelText('Model');
    fireEvent.focus(model);
    expect(modelList(container)).not.toBeNull();

    fireEvent.keyDown(model, { key: 'Escape' });
    expect(modelList(container)).toBeNull();
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'closeHarnessLaunch' }));

    fireEvent.keyDown(model, { key: 'Escape' });
    expect(send).toHaveBeenCalledWith({ method: 'closeHarnessLaunch', params: {} });
  });

  it('Return with a highlighted row fills the id instead of creating, and a second Return creates', () => {
    const { container, getByLabelText, send } = renderDialog();
    const model = getByLabelText('Model');
    fireEvent.focus(model);
    fireEvent.change(model, { target: { value: 'son' } });
    expect(highlightedRow(container)?.textContent).toBe('sonnet');

    fireEvent.keyDown(model, { key: 'Enter' });
    expect(model).toHaveValue('sonnet');
    expect(modelList(container)).toBeNull();
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'command' }));

    fireEvent.keyDown(document, { key: 'Enter' });
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command', params: { text: 'harness claude --no-auto-resume --model sonnet' },
    });
  });

  it('Return on a focused blank Model field creates with the default model', () => {
    const { container, getByLabelText, send } = renderDialog();
    const model = getByLabelText('Model');
    fireEvent.focus(model);
    expect(modelList(container)).not.toBeNull();
    expect(highlightedRow(container)).toBeNull();

    fireEvent.keyDown(model, { key: 'Enter' });
    expect(send).toHaveBeenNthCalledWith(1, { method: 'command', params: { text: 'harness claude --no-auto-resume' } });
  });

  it('keeps a model the new harness has and clears one it does not on a harness change', () => {
    const shared: HarnessLaunchView = {
      ...view,
      models: { claude: ['opus', 'shared'], opencode: ['shared', 'glm'], codex: [] },
    };
    const { getByLabelText } = renderDialog(shared);
    const model = getByLabelText('Model');
    const harness = getByLabelText('Harness');

    fireEvent.change(model, { target: { value: 'shared' } });
    fireEvent.change(harness, { target: { value: 'opencode' } });
    expect(model).toHaveValue('shared');

    fireEvent.change(model, { target: { value: 'opus' } });
    fireEvent.change(harness, { target: { value: 'codex' } });
    expect(model).toHaveValue('');
  });

  it('restores a remembered model that is still in the catalog and clears one that is not', () => {
    const dialog = renderDialog();
    fireEvent.change(dialog.getByLabelText('Model'), { target: { value: 'sonnet' } });
    dialog.show(null);

    dialog.show();
    expect(dialog.getByLabelText('Model')).toHaveValue('sonnet');
    dialog.show(null);

    const withoutSonnet: HarnessLaunchView = { ...view, models: { ...view.models, claude: ['opus'] } };
    dialog.show(withoutSonnet);
    expect(dialog.getByLabelText('Model')).toHaveValue('');
    expect((dialog.getByText('Create') as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps typed text but disables Create when a new view drops the id from the catalog', () => {
    const withoutSonnet: HarnessLaunchView = { ...view, models: { ...view.models, claude: ['opus'] } };
    const { getByLabelText, getByText, show } = renderDialog();
    fireEvent.change(getByLabelText('Model'), { target: { value: 'sonnet' } });
    expect((getByText('Create') as HTMLButtonElement).disabled).toBe(false);

    show(withoutSonnet);
    expect(getByLabelText('Model')).toHaveValue('sonnet');
    expect((getByText('Create') as HTMLButtonElement).disabled).toBe(true);
  });

  it('lists the models the roles use most in the blank dropdown', () => {
    const withRoles: HarnessLaunchView = {
      ...view,
      roleEntries: [[
        { harness: 'claude', model: 'sonnet' },
        { harness: 'claude', model: 'opus' },
        { harness: 'opencode', model: 'sonnet' },
      ]],
    };
    const { container, getByLabelText } = renderDialog(withRoles);
    fireEvent.focus(getByLabelText('Model'));
    expect(modelRows(container).map((row) => row.textContent)).toEqual(['sonnet', 'opus']);
  });

  it('keeps the Model accessible name while the dropdown is open', () => {
    const { container, getByLabelText } = renderDialog();
    fireEvent.focus(getByLabelText('Model'));
    expect(modelList(container)).not.toBeNull();
    expect(getByLabelText('Model')).toBeInstanceOf(HTMLInputElement);
  });

  it('renders the Role select first, defaulting to (none) and listing the delivered names in order', () => {
    const { container, getByLabelText } = renderDialog();
    const role = getByLabelText('Role') as HTMLSelectElement;
    expect(role.value).toBe('');
    expect([...role.querySelectorAll('option')].map((o) => o.value)).toEqual(['', 'planning', 'implementation']);
    expect([...role.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['(none)', 'planning', 'implementation']);
    const rows = container.querySelectorAll(':scope .harness-launch-form > label');
    expect(rows[0].textContent).toContain('Role');
  });

  it('disables the Role select showing only (none) when no role is launchable, and Create still submits today\'s command', () => {
    const { getByLabelText, getByText, send } = renderDialog({ ...view, launchableRoleNames: [] });
    const role = getByLabelText('Role') as HTMLSelectElement;
    expect(role.disabled).toBe(true);
    expect([...role.querySelectorAll('option')].map((o) => o.value)).toEqual(['']);
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, { method: 'command', params: { text: 'harness claude --no-auto-resume' } });
  });

  it('choosing a role disables and clears Harness, Model, and Effort and submits the role command', () => {
    const { getByLabelText, getByText, send } = renderDialog();
    fireEvent.change(getByLabelText('Model'), { target: { value: 'sonnet' } });
    fireEvent.change(getByLabelText(/Effort/), { target: { value: 'high' } });
    fireEvent.click(getByLabelText(/Auto-approve/));
    fireEvent.change(getByLabelText('Role'), { target: { value: 'planning' } });

    const harness = getByLabelText('Harness') as HTMLSelectElement;
    expect(harness.disabled).toBe(true);
    expect(harness.value).toBe('claude');
    const model = getByLabelText('Model') as HTMLInputElement;
    expect(model.disabled).toBe(true);
    expect(model.value).toBe('');
    const effort = getByLabelText(/Effort/) as HTMLSelectElement;
    expect(effort.disabled).toBe(true);
    expect(effort.value).toBe('');
    expect((getByLabelText('Label') as HTMLInputElement).disabled).toBe(false);

    const autoApprove = getByLabelText(/Auto-approve/) as HTMLInputElement;
    expect(autoApprove.disabled).toBe(false);
    expect(autoApprove.checked).toBe(true);
    expect(autoApprove.closest('label')!.textContent).toContain('Auto-approve (-y)');
    expect(autoApprove.closest('label')!.textContent).not.toContain('only');
    const autoResume = getByLabelText(/Auto-resume/) as HTMLInputElement;
    expect(autoResume.disabled).toBe(false);
    expect(autoResume.checked).toBe(true);
    expect(autoResume.closest('label')!.textContent).not.toContain('only');

    fireEvent.change(getByLabelText('Label'), { target: { value: 'quality' } });
    fireEvent.click(autoResume);
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command', params: { text: 'harness --role planning as quality --no-auto-resume' },
    });
  });

  it('choosing (none) again re-enables Harness, Model, and Effort with the retained name and reapplies the per-harness rules', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.change(getByLabelText('Model'), { target: { value: 'sonnet' } });
    fireEvent.change(getByLabelText(/Effort/), { target: { value: 'high' } });
    fireEvent.change(getByLabelText('Role'), { target: { value: 'planning' } });
    fireEvent.change(getByLabelText('Role'), { target: { value: '' } });

    const harness = getByLabelText('Harness') as HTMLSelectElement;
    expect(harness.disabled).toBe(false);
    expect(harness.value).toBe('claude');
    const model = getByLabelText('Model') as HTMLInputElement;
    expect(model.disabled).toBe(false);
    expect(model.value).toBe('');
    const effort = getByLabelText(/Effort/) as HTMLSelectElement;
    expect(effort.disabled).toBe(false);
    expect(effort.value).toBe('');

    const autoApprove = getByLabelText(/Auto-approve/) as HTMLInputElement;
    expect(autoApprove.disabled).toBe(false);
    expect(autoApprove.checked).toBe(true);
    expect(autoApprove.closest('label')!.textContent).toContain('— claude and codex only');
    const autoResume = getByLabelText(/Auto-resume/) as HTMLInputElement;
    expect(autoResume.disabled).toBe(true);
    expect(autoResume.checked).toBe(false);
    expect(autoResume.closest('label')!.textContent).toContain('— opencode and codex only');
  });

  it('keeps the walk-wide preferences as set when changing directly from one role to another', () => {
    const { getByLabelText, getByText, send } = renderDialog();
    fireEvent.change(getByLabelText('Role'), { target: { value: 'planning' } });
    fireEvent.click(getByLabelText(/Auto-approve/));
    fireEvent.change(getByLabelText('Role'), { target: { value: 'implementation' } });
    expect((getByLabelText(/Auto-approve/) as HTMLInputElement).checked).toBe(false);
    expect((getByLabelText(/Auto-resume/) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command', params: { text: 'harness --role implementation --no-auto-approve' },
    });
  });

  it('restores a remembered role on reopen with Create focused', () => {
    const dialog = renderDialog();
    fireEvent.change(dialog.getByLabelText('Role'), { target: { value: 'planning' } });
    dialog.show(null);

    dialog.show();
    expect((dialog.getByLabelText('Role') as HTMLSelectElement).value).toBe('planning');
    expect((dialog.getByLabelText('Harness') as HTMLSelectElement).disabled).toBe(true);
    expect(document.activeElement).toBe(dialog.getByText('Create'));
  });

  it('resets a remembered role that is no longer delivered to (none) on reopen', () => {
    const dialog = renderDialog();
    fireEvent.change(dialog.getByLabelText('Role'), { target: { value: 'planning' } });
    dialog.show(null);

    dialog.show({ ...view, launchableRoleNames: ['implementation'] });
    expect((dialog.getByLabelText('Role') as HTMLSelectElement).value).toBe('');
    expect((dialog.getByLabelText('Harness') as HTMLSelectElement).disabled).toBe(false);
  });

  it('disables Create when a new view drops the chosen role mid-dialog, until (none) is chosen', () => {
    const { getByLabelText, getByText, show, send } = renderDialog();
    fireEvent.change(getByLabelText('Role'), { target: { value: 'planning' } });
    expect((getByText('Create') as HTMLButtonElement).disabled).toBe(false);

    show({ ...view, launchableRoleNames: ['implementation'] });
    expect((getByText('Create') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'command' }));

    fireEvent.change(getByLabelText('Role'), { target: { value: '' } });
    expect((getByText('Create') as HTMLButtonElement).disabled).toBe(false);
  });

  it('renders the keep-alive fields after Auto-resume and before Model, with the limit disabled until the interval is entered', () => {
    const { getByLabelText } = renderDialog();
    const keepAlive = getByLabelText('Keep-alive (minutes)') as HTMLInputElement;
    const keepAliveLimit = getByLabelText('Keep-alive limit (minutes)') as HTMLInputElement;
    expect(keepAlive.closest('label')!.previousElementSibling!.textContent).toContain('Auto-resume');
    expect(keepAliveLimit.closest('label')!.nextElementSibling!.textContent).toContain('Model');
    expect(keepAlive.type).toBe('text');
    expect(keepAlive.inputMode).toBe('numeric');
    expect(keepAlive.placeholder).toBe('(off)');
    expect(keepAliveLimit.type).toBe('text');
    expect(keepAliveLimit.inputMode).toBe('numeric');
    expect(keepAliveLimit.placeholder).toBe('(unlimited)');
    expect(keepAliveLimit.disabled).toBe(true);
    fireEvent.change(keepAlive, { target: { value: '5' } });
    expect(keepAliveLimit.disabled).toBe(false);
  });

  it('clears and disables the limit when the interval is cleared to whitespace', () => {
    const { getByLabelText, getByText } = renderDialog();
    fireEvent.change(getByLabelText('Keep-alive (minutes)'), { target: { value: '5' } });
    fireEvent.change(getByLabelText('Keep-alive limit (minutes)'), { target: { value: '10' } });
    fireEvent.change(getByLabelText('Keep-alive (minutes)'), { target: { value: ' '.repeat(3) } });
    const keepAliveLimit = getByLabelText('Keep-alive limit (minutes)') as HTMLInputElement;
    expect(keepAliveLimit.value).toBe('');
    expect(keepAliveLimit.disabled).toBe(true);
    expect((getByText('Create') as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps both keep-alive fields enabled with their values through a role choice and submits the role command with both flags', () => {
    const { getByLabelText, getByText, send } = renderDialog();
    fireEvent.change(getByLabelText('Keep-alive (minutes)'), { target: { value: '1' } });
    fireEvent.change(getByLabelText('Keep-alive limit (minutes)'), { target: { value: '10' } });
    fireEvent.change(getByLabelText('Role'), { target: { value: 'planning' } });
    let keepAlive = getByLabelText('Keep-alive (minutes)') as HTMLInputElement;
    let keepAliveLimit = getByLabelText('Keep-alive limit (minutes)') as HTMLInputElement;
    expect(keepAlive.disabled).toBe(false);
    expect(keepAlive.value).toBe('1');
    expect(keepAliveLimit.disabled).toBe(false);
    expect(keepAliveLimit.value).toBe('10');
    fireEvent.change(getByLabelText('Role'), { target: { value: '' } });
    expect((getByLabelText('Keep-alive (minutes)') as HTMLInputElement).value).toBe('1');
    expect((getByLabelText('Keep-alive limit (minutes)') as HTMLInputElement).value).toBe('10');
    fireEvent.change(getByLabelText('Role'), { target: { value: 'planning' } });
    keepAlive = getByLabelText('Keep-alive (minutes)') as HTMLInputElement;
    keepAliveLimit = getByLabelText('Keep-alive limit (minutes)') as HTMLInputElement;
    expect(keepAlive.disabled).toBe(false);
    expect(keepAliveLimit.disabled).toBe(false);
    fireEvent.click(getByText('Create'));
    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'command', params: { text: 'harness --role planning --keep-alive 1 --keep-alive-limit 10' },
    });
  });

  it('remembers both keep-alive values across reopen', () => {
    const dialog = renderDialog();
    fireEvent.change(dialog.getByLabelText('Keep-alive (minutes)'), { target: { value: '7' } });
    fireEvent.change(dialog.getByLabelText('Keep-alive limit (minutes)'), { target: { value: '30' } });
    dialog.show(null);

    dialog.show();
    expect((dialog.getByLabelText('Keep-alive (minutes)') as HTMLInputElement).value).toBe('7');
    const keepAliveLimit = dialog.getByLabelText('Keep-alive limit (minutes)') as HTMLInputElement;
    expect(keepAliveLimit.value).toBe('30');
    expect(keepAliveLimit.disabled).toBe(false);
  });

  it('reopens an invalid remembered keep-alive value verbatim with Create disabled', () => {
    const dialog = renderDialog();
    fireEvent.change(dialog.getByLabelText('Keep-alive (minutes)'), { target: { value: '5m' } });
    expect((dialog.getByText('Create') as HTMLButtonElement).disabled).toBe(true);
    dialog.show(null);

    dialog.show();
    expect((dialog.getByLabelText('Keep-alive (minutes)') as HTMLInputElement).value).toBe('5m');
    expect((dialog.getByText('Create') as HTMLButtonElement).disabled).toBe(true);
  });

  it('disables Create with no message beside the fields for refused keep-alive values, and an equal limit enables it', () => {
    const { getByLabelText, getByText, send } = renderDialog();
    const interval = () => getByLabelText('Keep-alive (minutes)');
    const limit = () => getByLabelText('Keep-alive limit (minutes)');
    const createDisabled = () => (getByText('Create') as HTMLButtonElement).disabled;
    for (const value of ['0', '-5', '2.5', '5m', '1e2', '+5', '5.0']) {
      fireEvent.change(interval(), { target: { value } });
      expect(createDisabled()).toBe(true);
    }
    expect(interval().closest('label')!.textContent).toBe('Keep-alive (minutes)');
    expect(limit().closest('label')!.textContent).toBe('Keep-alive limit (minutes)');
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(send).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'command' }));

    fireEvent.change(interval(), { target: { value: '10' } });
    expect(createDisabled()).toBe(false);
    fireEvent.change(limit(), { target: { value: '0' } });
    expect(createDisabled()).toBe(true);
    fireEvent.change(limit(), { target: { value: '9' } });
    expect(createDisabled()).toBe(true);
    fireEvent.change(limit(), { target: { value: '10' } });
    expect(createDisabled()).toBe(false);
  });
});
