import { existsSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { atomicWriteFile } from '../atomic-write.js';
import { readJsonConfigFile, readProjectOrHomeFile } from '../plugins/files.js';
import type { ProjectOrHomeAttempt } from '../plugins/files.js';
import { listApplicationCommands } from '../application-commands.js';
import { normalizeCommandName } from '../shared/command-matching.js';
import { decodeCommandSettings } from './decode.js';
import type { CommandSetting, CommandSettingsRead } from './settings-types.js';

const FILE_NAME = 'commands.json';

function readAt(filePath: string): ProjectOrHomeAttempt<Record<string, CommandSetting>> {
  const read = readJsonConfigFile(filePath, FILE_NAME, (parsed, text) =>
    decodeCommandSettings(parsed, text), 'is unusable');
  if (read.problem !== undefined) return { ok: false, problem: read.problem };
  return { ok: true, value: read.value.values };
}

export function homeRestrictionsLifted(
  homePath: string,
  projectValues: Readonly<Record<string, CommandSetting>>,
): string[] {
  if (!existsSync(homePath)) return [];
  const home = readAt(homePath);
  if (!home.ok) return [];
  const lifted = (name: string): boolean => {
    const homeSetting = home.value[name];
    if (homeSetting === undefined) return false;
    const project = projectValues[name] ?? { enabled: true, agentAccess: true };
    return (!homeSetting.enabled && project.enabled) || (!homeSetting.agentAccess && project.agentAccess);
  };
  return listApplicationCommands().map(({ name }) => normalizeCommandName(name)).filter((name) => lifted(name));
}

export function readCommandSettings(
  root: string,
  home = os.homedir(),
): CommandSettingsRead {
  const homePath = path.join(home, '.janissary', FILE_NAME);
  const result = readProjectOrHomeFile(root, home, FILE_NAME, readAt);
  if (result.kind === 'chosen') {
    const overridden = result.source === 'project' ? homeRestrictionsLifted(homePath, result.value) : [];
    return {
      values: result.value, source: result.source, path: result.path,
      ...(overridden.length > 0 && { overridden }),
      ...(result.skippedProblem !== undefined && { problem: `${result.skippedProblem} — showing the ${result.source} commands file.` }),
    };
  }
  if (result.kind === 'broken') {
    return {
      values: {}, source: 'default', path: result.path, unusablePath: result.path,
      problem: `${result.problem} — showing default commands.`,
    };
  }
  return { values: {}, source: 'default', path: result.homePath };
}

export function serializeCommandSettings(
  values: Readonly<Record<string, CommandSetting>>,
): string {
  const members = listApplicationCommands().map(({ name }) => {
    const setting = values[normalizeCommandName(name)] ?? { enabled: true, agentAccess: true };
    return [name, { enabled: setting.enabled, agentAccess: setting.agentAccess }] as const;
  });
  const object = Object.fromEntries(members);
  return `${JSON.stringify(object, undefined, 2)}\n`;
}

export function writeCommandSettings(filePath: string, values: Readonly<Record<string, CommandSetting>>): boolean {
  try {
    mkdirSync(path.dirname(filePath), { recursive: true });
    atomicWriteFile(filePath, serializeCommandSettings(values));
    return true;
  } catch {
    return false;
  }
}
