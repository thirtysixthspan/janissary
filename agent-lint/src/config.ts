import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Rule, Severity } from './rule.js';

export class ConfigError extends Error {}

export interface ValidatedConfig {
  files: string[];
  ignores: string[];
  rules: Record<string, Severity>;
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

function validateRules(record: Record<string, unknown>, registry: Record<string, Rule>): Record<string, Severity> {
  const rules = record['rules'];
  if (!isRecord(rules)) {
    throw new ConfigError('rules must be an object mapping rule ids to severities');
  }
  const validated: [string, Severity][] = [];
  for (const [id, severity] of Object.entries(rules)) {
    if (!Object.hasOwn(registry, id)) {
      throw new ConfigError(`unknown rule id "${id}"`);
    }
    if (severity !== 'error' && severity !== 'warn' && severity !== 'off') {
      throw new ConfigError(`invalid severity for rule "${id}": ${JSON.stringify(severity) ?? String(severity)}`);
    }
    validated.push([id, severity]);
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
