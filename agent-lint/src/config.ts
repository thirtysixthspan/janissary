import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Rule, RuleOptions, Severity } from './rule.js';

export class ConfigError extends Error {}

export interface RuleSetting {
  severity: Severity;
  options: RuleOptions;
}

export interface ValidatedConfig {
  files: string[];
  ignores: string[];
  rules: Record<string, RuleSetting>;
}

export interface LoadedConfig {
  config: ValidatedConfig;
  configDir: string;
}

function errorDetail(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return error instanceof Error ? error.message : String(error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toStringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const list: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') {
      return undefined;
    }
    list.push(item);
  }
  return list;
}

function validateFiles(record: Record<string, unknown>): string[] {
  const files = toStringList(record['files']);
  if (files === undefined || files.length === 0) {
    throw new ConfigError('files must be a non-empty list of strings');
  }
  return files;
}

function validateIgnores(record: Record<string, unknown>): string[] {
  if (!Object.hasOwn(record, 'ignores')) {
    return [];
  }
  const ignores = toStringList(record['ignores']);
  if (ignores === undefined) {
    throw new ConfigError('ignores must be a list of strings');
  }
  return ignores;
}

function invalidSeverity(id: string, severity: unknown): ConfigError {
  return new ConfigError(`invalid severity for rule "${id}": ${JSON.stringify(severity) ?? String(severity)}`);
}

function validateRuleOptions(id: string, rule: Rule, options: RuleOptions): void {
  const validateOptions = rule.validateOptions;
  if (validateOptions !== undefined) {
    const detail = validateOptions(options);
    if (detail !== undefined) {
      throw new ConfigError(`invalid option for rule "${id}": ${detail}`);
    }
    return;
  }
  const unknown = Object.keys(options)[0];
  if (unknown !== undefined) {
    throw new ConfigError(`invalid option for rule "${id}": unknown option "${unknown}"`);
  }
}

function parseRuleSetting(id: string, rule: Rule, value: unknown): RuleSetting {
  if (isRecord(value)) {
    const { severity, ...options } = value;
    if (severity !== 'error' && severity !== 'warn' && severity !== 'off') {
      throw invalidSeverity(id, severity);
    }
    validateRuleOptions(id, rule, options);
    return { severity, options };
  }
  if (value !== 'error' && value !== 'warn' && value !== 'off') {
    throw invalidSeverity(id, value);
  }
  if (rule.validateOptions !== undefined) {
    throw new ConfigError(
      `rule "${id}" must be configured as an object with a "severity" key, not a bare severity`,
    );
  }
  return { severity: value, options: {} };
}

function validateRules(
  record: Record<string, unknown>,
  registry: Record<string, Rule>,
): Record<string, RuleSetting> {
  const rules = record['rules'];
  if (!isRecord(rules)) {
    throw new ConfigError('rules must be an object mapping rule ids to severities');
  }
  const validated: [string, RuleSetting][] = [];
  for (const [id, value] of Object.entries(rules)) {
    if (!Object.hasOwn(registry, id)) {
      throw new ConfigError(`unknown rule id "${id}"`);
    }
    const rule = registry[id];
    if (rule === undefined) {
      throw new ConfigError(`unknown rule id "${id}"`);
    }
    validated.push([id, parseRuleSetting(id, rule, value)]);
  }
  return Object.fromEntries(validated);
}

export function loadConfig(configPath: string, registry: Record<string, Rule>): LoadedConfig {
  let text: string;
  try {
    text = readFileSync(configPath, 'utf8');
  } catch (error) {
    throw new ConfigError(`cannot read config file "${configPath}": ${errorDetail(error)}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ConfigError(`config file "${configPath}" is not valid JSON`);
  }
  if (!isRecord(parsed)) {
    throw new ConfigError(`config file "${configPath}" must contain a JSON object`);
  }
  const files = validateFiles(parsed);
  const ignores = validateIgnores(parsed);
  const rules = validateRules(parsed, registry);
  return {
    config: { files, ignores, rules },
    configDir: path.dirname(path.resolve(configPath)),
  };
}
