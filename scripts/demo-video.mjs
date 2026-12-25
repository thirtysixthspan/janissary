#!/usr/bin/env node
import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { checkFiles } from './demo-video/files.mjs';
import { parseScript } from './demo-video/script.mjs';

const DEMO_NAME = /^[a-z0-9-]+$/;

function readScript(scriptPath) {
  let descriptor;
  try {
    descriptor = openSync(scriptPath, constants.O_RDONLY | constants.O_NONBLOCK);
  } catch (error) {
    return { problem: error?.code === 'ENOENT' ? 'no such file' : 'cannot be read' };
  }
  try {
    if (!fstatSync(descriptor).isFile()) {
      return { problem: 'not a regular file' };
    }
    return { text: readFileSync(descriptor, 'utf8') };
  } catch {
    return { problem: 'cannot be read' };
  } finally {
    closeSync(descriptor);
  }
}

function runCheck(args) {
  if (args.length !== 1) {
    console.error('usage: demo-video check <name>');
    return 1;
  }
  const name = args[0];
  if (!DEMO_NAME.test(name)) {
    console.log(`${name}: unknown demo`);
    return 1;
  }
  const demoDirectory = path.join(process.cwd(), 'demos', name);
  const scriptPath = path.join(demoDirectory, 'script.md');
  const script = readScript(scriptPath);
  if (script.problem !== undefined) {
    console.log(`demos/${name}/script.md: ${script.problem}`);
    return 1;
  }
  const parsed = parseScript(script.text);
  const files = checkFiles(demoDirectory, parsed.links);
  const lines = [
    ...parsed.problems.map((problem) => `script.md:${problem.line}: ${problem.message}`),
    ...(parsed.passages.length === 0 ? ['script.md:1: no spoken passage'] : []),
    ...files.linkProblems.map((problem) => `script.md:${problem.line}: ${problem.message}`),
    ...files.executableProblems.map((problem) => `${problem.path}: ${problem.message}`),
  ];
  const uniqueLines = [...new Set(lines)];
  if (uniqueLines.length > 0) {
    for (const line of uniqueLines) console.log(line);
    return 1;
  }
  console.log(`${name}: ok`);
  return 0;
}

const handlers = new Map([['check', runCheck]]);

function main(argv) {
  const subcommand = argv[0];
  if (subcommand === undefined) {
    console.error(`usage: demo-video <${[...handlers.keys()].join('|')}>`);
    return 1;
  }
  const args = argv.slice(1);
  const handler = handlers.get(subcommand);
  if (handler === undefined) {
    console.error(`unknown subcommand: ${subcommand} (available: ${[...handlers.keys()].join(', ')})`);
    return 1;
  }
  return handler(args);
}

process.exitCode = main(process.argv.slice(2));
