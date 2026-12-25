#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { checkFiles } from './demo-video/files.mjs';
import { planNarration } from './demo-video/narration.mjs';
import { pullDemos } from './demo-video/repository.mjs';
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

function runCommand(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: options.cwd, env: options.env ?? process.env, encoding: 'utf8' });
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '', error: result.error };
}

function runPull(args) {
  if (args.length > 0) {
    console.error('usage: demo-video pull');
    return 1;
  }
  try {
    const result = pullDemos(process.cwd(), process.env, runCommand);
    const firstLine = result.action === 'cloned' ? `Cloned ${result.repository} into demos/` : result.action === 'updated' ? 'Updated demos/ to the latest commit' : 'demos/ is already current';
    console.log(firstLine);
    console.log(result.demos.length > 0 ? `Demos: ${result.demos.join(', ')}` : 'Demos: none');
    return 0;
  } catch (error) {
    console.log(error instanceof Error ? error.message : 'pull failed');
    return 1;
  }
}

function runNarration(args) {
  if (args.length !== 1) {
    console.error('usage: demo-video narration <name>');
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
  const problemLines = parsed.problems.map((problem) => `script.md:${problem.line}: ${problem.message}`);
  if (parsed.passages.length === 0) problemLines.push('script.md:1: no spoken passage');
  if (problemLines.length > 0) {
    for (const line of problemLines) console.log(line);
    return 1;
  }
  let plan;
  try {
    plan = planNarration(parsed, name, process.cwd());
  } catch (error) {
    console.log(error instanceof Error ? error.message : 'narration failed');
    return 1;
  }
  for (const clip of plan.clips) {
    if (clip.classification !== 'to-make') continue;
    const waitingPath = path.relative(process.cwd(), clip.waitingPath).split(path.sep).join('/');
    console.log(`${clip.reason} ${waitingPath} ${clip.voiceField} ${clip.voiceValue} model ${clip.model}`);
    console.log(clip.text);
  }
  console.log(`${plan.toMake} clips to make, ${plan.reused} reused`);
  return plan.toMake === 0 ? 0 : 1;
}

const handlers = new Map([['check', runCheck], ['pull', runPull], ['narration', runNarration]]);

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
