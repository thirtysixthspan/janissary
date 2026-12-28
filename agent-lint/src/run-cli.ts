import { existsSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ConfigError, loadConfig, type LoadedConfig, type RuleSetting } from './config.js';
import { expandFiles } from './files.js';
import { lintFiles } from './lint.js';
import type { EnabledRule } from './lint.js';
import type { Rule } from './rule.js';
import { defaultRuleSeverities } from './rule-registry.js';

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

interface CliArgs {
  configPath: string | undefined;
  files: string[];
  rules: string[];
}

function parseCliArgs(args: string[]): CliArgs {
  let config: string | undefined;
  let files: string[];
  let rules: string[];
  try {
    const parsed = parseArgs({
      args,
      options: {
        config: { type: 'string' },
        file: { type: 'string', multiple: true },
        rule: { type: 'string', multiple: true },
      },
      strict: true,
    });
    config = parsed.values.config;
    files = parsed.values.file ?? [];
    rules = parsed.values.rule ?? [];
  } catch (error) {
    if (errorCode(error)?.startsWith('ERR_PARSE_ARGS')) {
      const detail = errorText(error).replace(/^TypeError \[[^\]]+]: /, '');
      throw new ConfigError(detail.split('. To specify a positional argument')[0]);
    }
    throw error;
  }
  if (config === '') {
    throw new ConfigError('--config requires a non-empty path');
  }
  if (files.some((pattern) => pattern === '')) {
    throw new ConfigError('--file requires a non-empty pattern');
  }
  if (rules.some((ruleId) => ruleId === '')) {
    throw new ConfigError('--rule requires a non-empty rule id');
  }
  return { configPath: config, files, rules };
}

function enabledFromRules(rules: Record<string, RuleSetting>, registry: Record<string, Rule>): EnabledRule[] {
  const enabled: EnabledRule[] = [];
  for (const [id, setting] of Object.entries(rules)) {
    if (setting.severity !== 'off') {
      const rule = registry[id];
      if (rule !== undefined) {
        enabled.push({ rule, severity: setting.severity, options: setting.options });
      }
    }
  }
  return enabled;
}

function enabledByDefault(registry: Record<string, Rule>): EnabledRule[] {
  return Object.values(registry).map((rule) => ({
    rule,
    severity: defaultRuleSeverities[rule.id] ?? 'error',
    options: {},
  }));
}

function resolveEnabled(
  selected: string[],
  configured: Record<string, RuleSetting> | undefined,
  registry: Record<string, Rule>,
): EnabledRule[] {
  for (const id of selected) {
    if (!Object.hasOwn(registry, id)) {
      throw new ConfigError(`unknown rule id "${id}"`);
    }
  }
  const base = configured ? enabledFromRules(configured, registry) : enabledByDefault(registry);
  if (selected.length === 0) {
    return base;
  }
  const wanted = new Set(selected);
  return base.filter(({ rule }) => wanted.has(rule.id));
}

export function runCli(
  args: string[],
  workingDirectory: string,
  registry: Record<string, Rule>,
  io: CliIo,
): number {
  try {
    const { configPath: configArg, files: filePatterns, rules: selectedRules } = parseCliArgs(args);
    const hasFiles = filePatterns.length > 0;
    let baseDir: string;
    let files: string[];
    let enabled: EnabledRule[];
    // --file overrides only the file list: a config in the working directory
    // still supplies rules when present, and stays required when no --file
    // names files. With --file and no config present, defaults apply.
    let loaded: LoadedConfig | undefined;
    if (configArg !== undefined) {
      loaded = loadConfig(path.resolve(workingDirectory, configArg), registry);
    } else {
      const defaultConfigPath = path.resolve(workingDirectory, 'agent-lint.config.json');
      if (!hasFiles || existsSync(defaultConfigPath)) {
        loaded = loadConfig(defaultConfigPath, registry);
      }
    }
    if (loaded) {
      baseDir = loaded.configDir;
      enabled = resolveEnabled(selectedRules, loaded.config.rules, registry);
      files = expandFiles(baseDir, hasFiles ? filePatterns : loaded.config.files, hasFiles ? [] : loaded.config.ignores);
    } else {
      baseDir = path.resolve(workingDirectory);
      enabled = resolveEnabled(selectedRules, undefined, registry);
      files = expandFiles(baseDir, filePatterns, []);
    }
    const sawError = lintFiles(files, baseDir, enabled, io.readFile, io.writeOut);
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
