import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const STAMP_PREFIX = '// Recorded from script.md sha256:';
const STAMP_LINE = /^\/\/ Recorded from script\.md sha256:.*(?:\r?\n|$)/gm;

function scriptStamp(scriptText) {
  return `${STAMP_PREFIX}${createHash('sha256').update(scriptText).digest('hex')}`;
}

// The stamp goes last, so a driver's first line stays its own.
export function stampDriver(driverText, scriptText) {
  return `${driverText.replaceAll(STAMP_LINE, '').trimEnd()}\n${scriptStamp(scriptText)}\n`;
}

// The driver of a take that worked, stamped for saving, or null when there is none to save.
export function recordedDriver(takeDirectory, scriptPath) {
  const driverPath = path.join(takeDirectory, 'driver.mjs');
  const takePath = path.join(takeDirectory, 'take.json');
  if (!existsSync(driverPath) || !existsSync(takePath)) return null;
  let take;
  try {
    take = JSON.parse(readFileSync(takePath, 'utf8'));
  } catch {
    return null;
  }
  if (take === null || typeof take !== 'object' || 'error' in take) return null;
  return stampDriver(readFileSync(driverPath, 'utf8'), readFileSync(scriptPath, 'utf8'));
}

export function startFromSavedDriver(root, name) {
  const savedPath = path.join(root, 'demos', name, 'driver.mjs');
  const saved = lstatSync(savedPath, { throwIfNoEntry: false });
  if (saved === undefined) return { state: 'none' };
  if (!saved.isFile()) throw new Error(`demos/${name}/driver.mjs is not a regular file`);
  const workingPath = path.join(root, 'temp', 'demos', name, 'driver.mjs');
  if (existsSync(workingPath)) {
    throw new Error(`temp/demos/${name}/driver.mjs already exists. Leaving it untouched.`);
  }
  mkdirSync(path.dirname(workingPath), { recursive: true });
  copyFileSync(savedPath, workingPath);
  const stamp = scriptStamp(readFileSync(path.join(root, 'demos', name, 'script.md'), 'utf8'));
  const unchanged = readFileSync(savedPath, 'utf8').split(/\r?\n/).includes(stamp);
  return { state: unchanged ? 'unchanged' : 'changed' };
}
