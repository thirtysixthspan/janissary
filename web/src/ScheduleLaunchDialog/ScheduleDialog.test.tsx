import React, { useState } from 'react';
import { render, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { ScheduleLaunchView } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';
import { ScheduleDialog } from './ScheduleDialog';
import type { ScheduleFields } from './schedule-command';

const view = { targets: ['janus', 'claude'], active: 'janus', runscripts: ['deploy', 'cleanup'] };

function makeClient() {
  const send = vi.fn();
  return { client: { send } as unknown as JanusClient, send };
}

function DialogOwner({ launchView, client }: { launchView: ScheduleLaunchView | null; client: JanusClient }) {
  const [remembered, onRemember] = useState<ScheduleFields | null>(null);
  return launchView && <ScheduleDialog view={launchView} client={client} remembered={remembered} onRemember={onRemember} />;
}

function renderDialog(launchView: ScheduleLaunchView = view) {
  const { client, send } = makeClient();
  const utils = render(<DialogOwner launchView={launchView} client={client} />);
  return {
    ...utils, send,
    show: (nextView: ScheduleLaunchView | null = view) => utils.rerender(<DialogOwner launchView={nextView} client={client} />),
  };
}
const CLOSE = { method: 'closeScheduleLaunch', params: {} };

function command(text: string) {
  return { method: 'command', params: { text } };
}

describe('ScheduleDialog', () => {
  it('renders a target option per delivered tab, defaulting to the active tab', () => {
    const { container } = renderDialog();
    const targetSelect = [...container.querySelectorAll('select')][0] as HTMLSelectElement;
    expect([...targetSelect.querySelectorAll('option')].map((o) => o.value)).toEqual(['system', 'tab:janus', 'tab:claude']);
    expect(targetSelect.value).toBe('tab:janus');
  });

  it('shows the date field only for the `on` type', () => {
    const { container, getByLabelText } = renderDialog();
    expect(container.querySelector('input[placeholder="aug 12"]')).toBeNull();
    fireEvent.change(getByLabelText(/Schedule type/), { target: { value: 'on' } });
    expect(container.querySelector('input[placeholder="aug 12"]')).not.toBeNull();
  });

  it('shows the interval field only for the `every` type, and hides the Time field', () => {
    const { container, getByLabelText, queryByLabelText } = renderDialog();
    fireEvent.change(getByLabelText(/Schedule type/), { target: { value: 'every' } });
    expect(container.querySelector('input[placeholder="5m"]')).not.toBeNull();
    expect(queryByLabelText(/Time/)).toBeNull();
  });

  it('shows the weekday field only for the `everyWeekday` type', () => {
    const { getByLabelText, queryByLabelText } = renderDialog();
    expect(queryByLabelText(/Weekday/)).toBeNull();
    fireEvent.change(getByLabelText(/Schedule type/), { target: { value: 'everyWeekday' } });
    expect(getByLabelText(/Weekday/)).not.toBeNull();
  });

  it('Schedule is disabled until name, command, and the type-specific field are present', () => {
    const { getByText, getByLabelText } = renderDialog();
    const button = getByText('Schedule') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.change(getByLabelText('Name'), { target: { value: 'fetch' } });
    fireEvent.change(getByLabelText('Command'), { target: { value: 'echo hi' } });
    expect(button.disabled).toBe(true);
    fireEvent.change(getByLabelText(/Time/), { target: { value: '3pm' } });
    expect(button.disabled).toBe(false);
  });

  it('Schedule submits the composed command and closes the dialog', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.change(getByLabelText('Name'), { target: { value: 'fetch' } });
    fireEvent.change(getByLabelText('Command'), { target: { value: 'echo hi' } });
    fireEvent.change(getByLabelText(/Time/), { target: { value: '3pm' } });
    fireEvent.click(getByText('Schedule'));
    expect(send).toHaveBeenNthCalledWith(1, command('schedule fetch at 3pm echo hi'));
    expect(send).toHaveBeenNthCalledWith(2, CLOSE);
  });

  it('assembles an `in TAB` clause when a non-active target is chosen', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.change(getByLabelText('Name'), { target: { value: 'fetch' } });
    fireEvent.change(getByLabelText('Command'), { target: { value: 'echo hi' } });
    fireEvent.change(getByLabelText(/Time/), { target: { value: '3pm' } });
    fireEvent.change(getByLabelText(/Schedule target/), { target: { value: 'tab:claude' } });
    fireEvent.click(getByText('Schedule'));
    expect(send).toHaveBeenNthCalledWith(1, command('schedule fetch in claude at 3pm echo hi'));
  });

  it('Enter submits the composed command once the form is valid', () => {
    const { getByLabelText, send } = renderDialog();
    fireEvent.change(getByLabelText('Name'), { target: { value: 'fetch' } });
    fireEvent.change(getByLabelText('Command'), { target: { value: 'echo hi' } });
    fireEvent.change(getByLabelText(/Time/), { target: { value: '3pm' } });
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(send).toHaveBeenNthCalledWith(1, command('schedule fetch at 3pm echo hi'));
    expect(send).toHaveBeenNthCalledWith(2, CLOSE);
  });

  it('Enter does nothing while the form is incomplete', () => {
    const { getByLabelText, send } = renderDialog();
    fireEvent.change(getByLabelText('Name'), { target: { value: 'fetch' } });
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(send).not.toHaveBeenCalled();
  });

  it('Cancel closes the dialog without submitting a command', () => {
    const { getByText, send } = renderDialog();
    fireEvent.click(getByText('Cancel'));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(CLOSE);
  });

  it('Escape closes the dialog without submitting a command', () => {
    const { send } = renderDialog();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(CLOSE);
  });

  it('keeps the dialog open when the user clicks outside it', () => {
    const { send } = renderDialog();
    fireEvent.click(document.body);
    expect(send).not.toHaveBeenCalled();
  });

  it('restores the previous selections when reopened within the run', () => {
    const dialog = renderDialog();
    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'fetch' } });
    fireEvent.change(dialog.getByLabelText(/Schedule target/), { target: { value: 'tab:claude' } });
    dialog.show(null);

    dialog.show();
    expect((dialog.getByLabelText('Name') as HTMLInputElement).value).toBe('fetch');
    expect((dialog.getByLabelText(/Schedule target/) as HTMLSelectElement).value).toBe('tab:claude');
  });

  it('defaults to project ownership when opened from the managed system shell', () => {
    const { getByLabelText } = renderDialog({ ...view, active: 'system' });
    expect((getByLabelText(/Schedule target/) as HTMLSelectElement).value).toBe('system');
  });

  it('submits a system schedule through the command RPC and closes after it', () => {
    const { getByText, getByLabelText, send } = renderDialog();
    fireEvent.change(getByLabelText('Name'), { target: { value: 'deploy' } });
    fireEvent.change(getByLabelText(/Schedule target/), { target: { value: 'system' } });
    fireEvent.change(getByLabelText(/Runscript/), { target: { value: 'deploy' } });
    fireEvent.change(getByLabelText(/Time/), { target: { value: '3pm' } });
    fireEvent.click(getByText('Schedule'));
    expect(send).toHaveBeenNthCalledWith(1, command('schedule system deploy at 3pm script deploy'));
    expect(send).toHaveBeenNthCalledWith(2, CLOSE);
  });

  it('offers only the runscript names supplied in the launch snapshot', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.change(getByLabelText(/Schedule target/), { target: { value: 'system' } });
    const scripts = getByLabelText(/Runscript/) as HTMLSelectElement;
    expect([...scripts.options].map((option) => option.value)).toEqual(['', 'deploy', 'cleanup']);
  });

  it('shows an accessible empty runscript state and keeps system submission disabled', () => {
    const { getByLabelText, getByRole, getByText } = renderDialog({ ...view, runscripts: [] });
    fireEvent.change(getByLabelText('Name'), { target: { value: 'deploy' } });
    fireEvent.change(getByLabelText(/Schedule target/), { target: { value: 'system' } });
    fireEvent.change(getByLabelText(/Time/), { target: { value: '3pm' } });
    const picker = getByLabelText(/Runscript/);
    expect(picker).toBeDisabled();
    expect(picker).toHaveAttribute('aria-describedby', 'schedule-runscript-empty');
    expect(getByRole('status')).toHaveTextContent('Add a valid .rs file under .janissary/scripts/.');
    expect(getByText('Schedule')).toBeDisabled();
  });

  it('keeps a removed runscript cleared after catalog refresh and dialog reopen', () => {
    const dialog = renderDialog();
    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'deploy-nightly' } });
    fireEvent.change(dialog.getByLabelText('Command'), { target: { value: 'echo retained' } });
    fireEvent.change(dialog.getByLabelText(/Schedule target/), { target: { value: 'system' } });
    fireEvent.change(dialog.getByLabelText(/Runscript/), { target: { value: 'deploy' } });
    fireEvent.change(dialog.getByLabelText(/Time/), { target: { value: '3pm' } });
    dialog.show({ ...view, runscripts: ['cleanup'] });
    expect((dialog.getByLabelText(/Runscript/) as HTMLSelectElement).value).toBe('');
    expect(dialog.getByText('Schedule')).toBeDisabled();

    dialog.show(view);
    expect((dialog.getByLabelText(/Runscript/) as HTMLSelectElement).value).toBe('');
    expect(dialog.getByText('Schedule')).toBeDisabled();
    fireEvent.change(dialog.getByLabelText(/Schedule target/), { target: { value: 'tab:janus' } });
    expect((dialog.getByLabelText('Command') as HTMLInputElement).value).toBe('echo retained');
    dialog.show(null);

    dialog.show();
    expect((dialog.getByLabelText('Name') as HTMLInputElement).value).toBe('deploy-nightly');
    expect((dialog.getByLabelText(/Schedule target/) as HTMLSelectElement).value).toBe('tab:janus');
    fireEvent.change(dialog.getByLabelText(/Schedule target/), { target: { value: 'system' } });
    expect((dialog.getByLabelText(/Runscript/) as HTMLSelectElement).value).toBe('');
    expect(dialog.getByText('Schedule')).toBeDisabled();
    fireEvent.change(dialog.getByLabelText(/Runscript/), { target: { value: 'deploy' } });
    expect(dialog.getByText('Schedule')).not.toBeDisabled();
  });

  it('preserves the tab command draft while switching to and from system mode', () => {
    const { getByLabelText } = renderDialog();
    fireEvent.change(getByLabelText('Command'), { target: { value: 'echo hi' } });
    fireEvent.change(getByLabelText(/Schedule target/), { target: { value: 'system' } });
    fireEvent.change(getByLabelText(/Runscript/), { target: { value: 'deploy' } });
    fireEvent.change(getByLabelText(/Schedule target/), { target: { value: 'tab:janus' } });
    expect((getByLabelText('Command') as HTMLInputElement).value).toBe('echo hi');
  });

  it('remembers the project target and runscript across dialog reopens', () => {
    const dialog = renderDialog();
    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'deploy' } });
    fireEvent.change(dialog.getByLabelText(/Schedule target/), { target: { value: 'system' } });
    fireEvent.change(dialog.getByLabelText(/Runscript/), { target: { value: 'cleanup' } });
    dialog.show(null);

    dialog.show();
    expect((dialog.getByLabelText(/Schedule target/) as HTMLSelectElement).value).toBe('system');
    expect((dialog.getByLabelText(/Runscript/) as HTMLSelectElement).value).toBe('cleanup');
  });

  it('does not focus the Schedule button on a fresh dialog with no remembered settings', () => {
    const { getByText } = renderDialog();
    expect(document.activeElement).not.toBe(getByText('Schedule'));
  });

  it('starts from defaults in a fresh owner after another owner was edited', () => {
    const first = renderDialog();
    fireEvent.change(first.getByLabelText('Name'), { target: { value: 'deploy' } });
    first.unmount();

    const fresh = renderDialog();
    expect(fresh.getByLabelText('Name')).toHaveValue('');
  });

  it('focuses the Schedule button when reopened with remembered settings', () => {
    const dialog = renderDialog();
    fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'fetch' } });
    fireEvent.change(dialog.getByLabelText('Command'), { target: { value: 'echo hi' } });
    fireEvent.change(dialog.getByLabelText(/Time/), { target: { value: '3pm' } });
    dialog.show(null);

    dialog.show();
    expect(document.activeElement).toBe(dialog.getByText('Schedule'));
  });

  it('Schedule is enabled for the `on` type once a date is entered', () => {
    const { container, getByText, getByLabelText } = renderDialog();
    const button = getByText('Schedule') as HTMLButtonElement;
    fireEvent.change(getByLabelText('Name'), { target: { value: 'fetch' } });
    fireEvent.change(getByLabelText('Command'), { target: { value: 'echo hi' } });
    fireEvent.change(getByLabelText(/Schedule type/), { target: { value: 'on' } });
    expect(button.disabled).toBe(true);
    fireEvent.change(container.querySelector('input[placeholder="aug 12"]')!, { target: { value: 'aug 12' } });
    expect(button.disabled).toBe(false);
  });

  it('Schedule is enabled for the `every` type once an interval is entered', () => {
    const { container, getByText, getByLabelText } = renderDialog();
    const button = getByText('Schedule') as HTMLButtonElement;
    fireEvent.change(getByLabelText('Name'), { target: { value: 'fetch' } });
    fireEvent.change(getByLabelText('Command'), { target: { value: 'echo hi' } });
    fireEvent.change(getByLabelText(/Schedule type/), { target: { value: 'every' } });
    expect(button.disabled).toBe(true);
    fireEvent.change(container.querySelector('input[placeholder="5m"]')!, { target: { value: '5m' } });
    expect(button.disabled).toBe(false);
  });

  it('Schedule is enabled for the `everyDay` type once a time is entered', () => {
    const { getByText, getByLabelText } = renderDialog();
    const button = getByText('Schedule') as HTMLButtonElement;
    fireEvent.change(getByLabelText('Name'), { target: { value: 'fetch' } });
    fireEvent.change(getByLabelText('Command'), { target: { value: 'echo hi' } });
    fireEvent.change(getByLabelText(/Schedule type/), { target: { value: 'everyDay' } });
    expect(button.disabled).toBe(true);
    fireEvent.change(getByLabelText(/Time/), { target: { value: '9am' } });
    expect(button.disabled).toBe(false);
  });

  it('Schedule is enabled for the `everyWeekday` type once a time is entered, and a weekday can be chosen', () => {
    const { getByText, getByLabelText } = renderDialog();
    const button = getByText('Schedule') as HTMLButtonElement;
    fireEvent.change(getByLabelText('Name'), { target: { value: 'fetch' } });
    fireEvent.change(getByLabelText('Command'), { target: { value: 'echo hi' } });
    fireEvent.change(getByLabelText(/Schedule type/), { target: { value: 'everyWeekday' } });
    fireEvent.change(getByLabelText(/Weekday/), { target: { value: 'friday' } });
    expect(button.disabled).toBe(true);
    fireEvent.change(getByLabelText(/Time/), { target: { value: '9am' } });
    expect(button.disabled).toBe(false);
  });
});
