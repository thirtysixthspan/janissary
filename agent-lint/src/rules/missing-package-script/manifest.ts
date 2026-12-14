import { readFileSync } from 'node:fs';
import path from 'node:path';

const cache = new Map<string, Set<string> | null>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function loadUncached(manifestPath: string): Set<string> | null {
  let parsed: unknown;
  try {
    const text = readFileSync(manifestPath, 'utf8');
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) {
    return null;
  }
  const scripts: unknown = parsed['scripts'];
  if (!isRecord(scripts)) {
    return new Set<string>();
  }
  return new Set(Object.keys(scripts));
}

export function loadScriptNames(configDir: string, prefix: string | undefined): Set<string> | null {
  const manifestPath = path.resolve(configDir, prefix ?? '', 'package.json');
  if (cache.has(manifestPath)) {
    return cache.get(manifestPath) ?? null;
  }
  const result = loadUncached(manifestPath);
  cache.set(manifestPath, result);
  return result;
}
