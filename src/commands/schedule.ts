import type { Command, CommandManagers } from './types.js';
import type { ScheduleEntry, ScheduleParseResult } from '../schedule/types.js';
import type { Tab } from '../tab/types.js';
import { parseScheduleCommand } from '../schedule/index.js';
import { formatSchedule, fmtNextRun } from '../schedule/display.js';
import { byLabelOrAlias } from '../tab/lookup.js';
import { canRunSchedules } from '../schedule/targets.js';
import { appendCommandOutput } from '../command/append.js';
import { readRunscript } from '../schedule/system/runscript-files.js';
import { normalizeCommandName } from '../shared/command-matching.js';

// Resolve the tab a schedule operation applies to: the issuing tab by default, or the
// `in <tab>` target, typed as a label or display alias like any other tab reference. Only a
// typed target goes through the alias lookup; the issuing tab's own label is already canonical.
// Agent and harness tabs can hold schedules, and so can a plugin tab that owns a terminal to type
// into; image/page/markdown views cannot run commands, so scheduling into them is rejected.
function resolveTargetTab(target: string | undefined, own: string, managers: CommandManagers): Tab | { error: string } {
  const label = target ?? own;
  const tab = target === undefined ? managers.tab.byLabel(own) : byLabelOrAlias(managers.tab.tabs, target);
  if (!tab) return { error: `No tab named "${label}".` };
  if (!canRunSchedules(tab, managers)) {
    return { error: `Tab "${label}" cannot run scheduled commands.` };
  }
  return tab;
}

function scheduleChange(parsed: Exclude<ScheduleParseResult, { error: string }>, current: ScheduleEntry[], suffix: string) {
  if (parsed.action === 'list') return { message: formatSchedule(current) };
  if (parsed.action === 'add') {
    if (current.some((entry) => entry.id === parsed.name)) return { message: `A scheduled command named "${parsed.name}" already exists${suffix}.` };
    const entry: ScheduleEntry = { ...parsed.entry, id: parsed.name };
    return { next: [...current, entry], message: `Scheduled ${entry.id}${suffix}: ${entry.spec} — ${entry.command}` };
  }
  if (parsed.action === 'cancel') {
    const next = current.filter((entry) => entry.id !== parsed.id);
    if (next.length === current.length) return { message: `No scheduled command "${parsed.id}"${suffix}.` };
    return { next, message: `Cancelled ${parsed.id}${suffix}.` };
  }
  if (current.length === 0) return { message: `No scheduled commands${suffix}.` };
  return { next: [], message: `Cleared ${current.length} scheduled command${current.length === 1 ? '' : 's'}${suffix}.` };
}

export const command: Command = {
  name: 'schedule',
  match: (command_) => /^schedule\b/i.test(command_),
  samples: ['schedule', 'schedule list'],
  run: (command_, tab, managers, invocation) => {
    if (normalizeCommandName(command_) === 'schedule') { managers.schedule.openScheduleLaunch(); return; }
    const parsed = parseScheduleCommand(command_.replace(/^schedule\b\s*/i, ''), new Date());
    const append = (text: string) => appendCommandOutput(managers, tab.label, { input: command_, output: text }, invocation);
    if ('error' in parsed) { append(parsed.error); return; }
    if ('scope' in parsed) { runSystemSchedule(parsed, append, managers); return; }
    const target = resolveTargetTab(parsed.target, tab.label, managers);
    if ('error' in target) { append(target.error); return; }
    const suffix = target.label === tab.label ? '' : ` in ${target.label}`;
    const current = managers.schedule.get(target.label) ?? [];
    const { next, message } = scheduleChange(parsed, current, suffix);
    if (!next) { append(message); return; }
    managers.schedule.set(target.label, next);
    append(message);
  },
};

function runSystemSchedule(
  parsed: Extract<ScheduleParseResult, { scope: 'system' }>,
  append: (text: string) => void,
  managers: CommandManagers,
): void {
  const owner = managers.systemSchedule;
  if (parsed.action === 'list') {
    const entries = owner.list();
    append(entries.length === 0 ? 'No scheduled commands in system.' : entries.map((entry) =>
      `${entry.id}  ${entry.spec}  ${entry.paused === true ? '(paused)' : `(next: ${fmtNextRun(entry.nextRun)})`}  script ${entry.script}`,
    ).join('\n'));
    return;
  }
  if (parsed.action === 'add') {
    addSystemSchedule(parsed, append, managers);
    return;
  }
  if (parsed.action === 'pause') {
    pauseSystemSchedule(parsed, append, managers);
    return;
  }
  if (parsed.action === 'resume') {
    resumeSystemSchedule(parsed, append, managers);
    return;
  }
  if (parsed.action === 'cancel') {
    const count = owner.list().filter((entry) => entry.id === parsed.id).length;
    if (count === 0) { append(`No scheduled command "${parsed.id}" in system.`); return; }
    const result = owner.cancelByName(parsed.id);
    append(result.ok ? `Cancelled ${parsed.id} in system.` : 'Could not save system schedules.');
    return;
  }
  const count = owner.list().length;
  if (count === 0) { append('No scheduled commands in system.'); return; }
  const result = owner.clear();
  append(result.ok ? `Cleared ${count} scheduled commands in system.` : 'Could not save system schedules.');
}

function resumeSystemSchedule(
  parsed: Extract<ScheduleParseResult, { scope: 'system'; action: 'resume' }>,
  append: (text: string) => void,
  managers: CommandManagers,
): void {
  const owner = managers.systemSchedule;
  const count = owner.list().filter((entry) => entry.id === parsed.id && entry.paused === true).length;
  if (count === 0) { append(`No paused scheduled command "${parsed.id}" in system.`); return; }
  const result = owner.resumeByName(parsed.id);
  append(result.ok ? `Resumed ${parsed.id} in system.` : 'Could not save system schedules.');
}

function pauseSystemSchedule(
  parsed: Extract<ScheduleParseResult, { scope: 'system'; action: 'pause' }>,
  append: (text: string) => void,
  managers: CommandManagers,
): void {
  const owner = managers.systemSchedule;
  const count = owner.list().filter((entry) => entry.id === parsed.id && entry.recurring).length;
  if (count === 0) { append(`No recurring scheduled command "${parsed.id}" in system.`); return; }
  const result = owner.pauseByName(parsed.id);
  append(result.ok ? `Paused ${parsed.id} in system.` : 'Could not save system schedules.');
}

function addSystemSchedule(
  parsed: Extract<ScheduleParseResult, { scope: 'system'; action: 'add' }>,
  append: (text: string) => void,
  managers: CommandManagers,
): void {
  let scriptExists: boolean;
  try {
    scriptExists = readRunscript(managers.tab.launchDir, parsed.script).exists;
  } catch {
    append(`Could not read runscript "${parsed.script}".`);
    return;
  }
  if (!scriptExists) { append(`No runscript named "${parsed.script}".`); return; }
  const result = managers.systemSchedule.add({ ...parsed.entry, id: parsed.name, script: parsed.script });
  append(result.ok ? `Scheduled ${parsed.name} system: ${parsed.entry.spec} (script ${parsed.script}).` : 'Could not save system schedule.');
}
