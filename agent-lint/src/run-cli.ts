import path from 'node:path';
import { parseArgs } from 'node:util';
import { ConfigError, loadConfig } from './config.js';
import { expandFiles } from './files.js';
import { lintFiles } from './lint.js';
import type { EnabledRule } from './lint.js';
import type { Rule } from './rule.js';

export interface CliIo {
  readFile: (absolutePath: string) => string;
  writeOut: (line: string) => void;
  writeErr: (line: string) => void;
}

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseConfigPath(args: string[]): string | undefined {
  let values: Record<string, string | boolean | string[] | undefined>;
  try {
    ({ values } = parseArgs({
      args,
      options: { config: { type: 'string' } },
      strict: true,
    }));
  } catch (error) {
    if (errorCode(error)?.startsWith('ERR_PARSE_ARGS')) {
      throw new ConfigError(errorText(error).replace(/^TypeError \[[^\]]+]: /, ''));
    }
    throw error;
  }
  const config = values['config'];
  if (config === '') {
    throw new ConfigError('--config requires a non-empty path');
  }
  return typeof config === 'string' ? config : undefined;
}

export function runCli(
  args: string[],
  workingDirectory: string,
  registry: Record<string, Rule>,
  io: CliIo,
): number {
  try {
    const configPath = path.resolve(workingDirectory, parseConfigPath(args) ?? 'agent-lint.config.json');
    const { config, configDir } = loadConfig(configPath, registry);
    const files = expandFiles(configDir, config.files, config.ignores);
    const enabled: EnabledRule[] = [];
    for (const [id, severity] of Object.entries(config.rules)) {
      if (severity !== 'off') {
        enabled.push({ rule: registry[id], severity });
      }
    }
    const sawError = lintFiles(files, configDir, enabled, io.readFile, io.writeOut);
    return sawError ? 1 : 0;
  } catch (error) {
    if (error instanceof ConfigError) {
      io.writeErr(`${JSON.stringify({ error: 'config', message: error.message })}\n`);
    } else {
      io.writeErr(`${JSON.stringify({ error: 'internal', message: errorText(error) })}\n`);
    }
    return 2;
  }
}
