import { closeSync, openSync, readSync, readdirSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const EXECUTABLE_MESSAGE = 'executable script in demo directory';

function isWebOrAnchor(destination) {
  return SCHEME.test(destination) || destination.startsWith('//') || destination.startsWith('#');
}

function decodeDestination(destination) {
  try {
    return decodeURIComponent(destination);
  } catch {
    return destination;
  }
}

function hasShebang(filePath) {
  const prefix = Buffer.alloc(2);
  let descriptor;
  try {
    descriptor = openSync(filePath, 'r');
    const read = readSync(descriptor, prefix, 0, 2, 0);
    return read >= 2 && prefix[0] === 0x23 && prefix[1] === 0x21;
  } catch {
    return false;
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function isExecutable(filePath, stats) {
  return (stats.mode & 0o111) !== 0 || hasShebang(filePath);
}

function sortedBy(items, keyOf) {
  const byKey = new Map(items.map((item) => [keyOf(item), item]));
  const keys = items.map((item) => keyOf(item)).toSorted((a, b) => a.localeCompare(b));
  return keys.map((key) => byKey.get(key));
}

function collectExecutableProblems(demoDirectory) {
  const problems = [];
  const walk = (directory, relativeDirectory) => {
    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    const sortedEntries = sortedBy(entries, (entry) => entry.name);
    for (const entry of sortedEntries) {
      const fullPath = path.join(directory, entry.name);
      const relativePath = relativeDirectory === '' ? entry.name : `${relativeDirectory}/${entry.name}`;
      if (entry.isSymbolicLink()) {
        let stats;
        try {
          stats = statSync(fullPath);
        } catch {
          continue;
        }
        if (stats.isFile() && isExecutable(fullPath, stats)) {
          problems.push({ path: relativePath, message: EXECUTABLE_MESSAGE });
        }
        continue;
      }
      if (entry.isDirectory()) {
        if (relativePath !== 'data') walk(fullPath, relativePath);
        continue;
      }
      if (entry.isFile()) {
        let stats;
        try {
          stats = statSync(fullPath);
        } catch {
          continue;
        }
        if (isExecutable(fullPath, stats)) {
          problems.push({ path: relativePath, message: EXECUTABLE_MESSAGE });
        }
      }
    }
  };
  walk(demoDirectory, '');
  return sortedBy(problems, (problem) => problem.path);
}

function linkIsProblem(realDemoDirectory, destination) {
  if (isWebOrAnchor(destination)) return false;
  const withoutFragment = destination.split('#', 1)[0];
  if (withoutFragment === '') return true;
  const decoded = decodeDestination(withoutFragment);
  if (path.isAbsolute(decoded)) return true;
  if (realDemoDirectory === null) return true;
  const resolved = path.resolve(realDemoDirectory, decoded);
  let realTarget;
  try {
    realTarget = realpathSync(resolved);
  } catch {
    return true;
  }
  if (realTarget !== realDemoDirectory && !realTarget.startsWith(`${realDemoDirectory}${path.sep}`)) return true;
  let stats;
  try {
    stats = statSync(realTarget);
  } catch {
    return true;
  }
  return !stats.isFile();
}

function realPathOrNull(directory) {
  try {
    return realpathSync(directory);
  } catch {
    return null;
  }
}

export function checkFiles(demoDirectory, links) {
  const realDemoDirectory = realPathOrNull(demoDirectory);
  const safeLinks = links ?? [];
  const linkProblems = [];
  for (const link of safeLinks) {
    const destination = String(link.destination ?? '');
    if (linkIsProblem(realDemoDirectory, destination)) {
      linkProblems.push({ line: link.line, message: `${destination}: missing or outside demo directory` });
    }
  }
  return {
    linkProblems,
    executableProblems: collectExecutableProblems(demoDirectory),
  };
}
