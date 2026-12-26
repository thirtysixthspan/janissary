import { existsSync } from 'node:fs';
import path from 'node:path';
import { atomicWriteFile } from '../atomic-write.js';
import { defaultConfigContent } from '../config.js';
import { confirm, type Terminal } from './confirm.js';
import { editedInitFiles, offerInitCommit } from './init-commit.js';
import { scaffoldProject } from './init.js';

type ConfigAction = 'install' | 'overwrite' | 'keep';

const CONFIG_REPORT: Record<ConfigAction, string> = {
  install: 'Installed .janissary/config.json with the default settings.',
  overwrite: 'Overwrote .janissary/config.json with the default settings.',
  keep: 'Kept the existing .janissary/config.json.',
};

async function chooseConfigAction(configPath: string, terminal: Terminal): Promise<ConfigAction> {
  if (!existsSync(configPath)) return 'install';
  const approved = await confirm(
    '.janissary/config.json already exists. Overwrite it with the default settings?', terminal,
  );
  return approved ? 'overwrite' : 'keep';
}

// `janus init`: the overwrite question is settled before the first write, so interrupting it leaves the
// project as it was. The commit offer comes last, once there are files to name.
export async function runInit(projectDir: string, terminal: Terminal): Promise<void> {
  const configPath = path.join(projectDir, '.janissary', 'config.json');
  const configAction = await chooseConfigAction(configPath, terminal);
  const edited = await editedInitFiles(projectDir);

  const created = scaffoldProject(projectDir);
  if (configAction !== 'keep') atomicWriteFile(configPath, defaultConfigContent());

  terminal.output.write([
    `Scaffolded ai/ and product/ in ${projectDir}:`,
    ...created.map((dir) => `  ${dir}`),
    'Installed .codex/ and .claude/ configurations (standard files overwritten).',
    '.gitignore keeps .janissary/ state out of commits.',
    CONFIG_REPORT[configAction],
    '',
  ].join('\n'));
  await offerInitCommit(projectDir, edited, terminal);
}
