import { globSync, statSync } from 'node:fs';
import path from 'node:path';
import { ConfigError } from './config.js';

function isRegularFile(file: string): boolean {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

function expandPattern(pattern: string, configDir: string): string[] {
  let matches: string[];
  try {
    matches = globSync(pattern, { cwd: configDir });
  } catch {
    return [];
  }
  return matches
    .map((match) => (path.isAbsolute(match) ? match : path.resolve(configDir, match)))
    .filter((file) => isRegularFile(file));
}

export function expandFiles(configDir: string, files: string[], ignores: string[]): string[] {
  const collected: string[] = [];
  for (const pattern of files) {
    const matched = expandPattern(pattern, configDir);
    if (matched.length === 0) {
      throw new ConfigError(`files pattern "${pattern}" matches no file`);
    }
    collected.push(...matched);
  }
  const ignored = new Set<string>();
  for (const pattern of ignores) {
    for (const file of expandPattern(pattern, configDir)) {
      ignored.add(file);
    }
  }
  return [...new Set(collected)].filter((file) => !ignored.has(file)).toSorted((a, b) => a.localeCompare(b));
}
