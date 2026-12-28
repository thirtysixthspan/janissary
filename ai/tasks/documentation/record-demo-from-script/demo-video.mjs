#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { closeSync, constants, fstatSync, openSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { assembleDemo } from './demo-video/assemble.mjs';
import { startFromSavedDriver } from './demo-video/driver.mjs';
import { checkFiles } from './demo-video/files.mjs';
import { planNarration } from './demo-video/narration.mjs';
import { pullDemos, pushDemos } from './demo-video/repository.mjs';
import { recordTake } from './demo-video/recorder.mjs';
import { releaseDemo } from './demo-video/release.mjs';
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

function loadParsedDemo(name) {
  if (!DEMO_NAME.test(name)) {
    console.log(`${name}: unknown demo`);
    return null;
  }
  const demoDirectory = path.join(process.cwd(), 'demos', name);
  const scriptPath = path.join(demoDirectory, 'script.md');
  const script = readScript(scriptPath);
  if (script.problem !== undefined) {
    console.log(`demos/${name}/script.md: ${script.problem}`);
    return null;
  }
  const parsed = parseScript(script.text);
  const problemLines = parsed.problems.map((problem) => `script.md:${problem.line}: ${problem.message}`);
  if (parsed.passages.length === 0) problemLines.push('script.md:1: no spoken passage');
  return { demoDirectory, parsed, problemLines };
}

function runCheck(args) {
  if (args.length !== 1) {
    console.error('usage: demo-video check <name>');
    return 1;
  }
  const name = args[0];
  const loaded = loadParsedDemo(name);
  if (loaded === null) return 1;
  const files = checkFiles(loaded.demoDirectory, loaded.parsed.links);
  const lines = [
    ...loaded.problemLines,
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
  const loaded = loadParsedDemo(name);
  if (loaded === null) return 1;
  if (loaded.problemLines.length > 0) {
    for (const line of loaded.problemLines) console.log(line);
    return 1;
  }
  let plan;
  try {
    plan = planNarration(loaded.parsed, name, process.cwd());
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

function runPush(args) {
  if (args.length !== 1) {
    console.error('usage: demo-video push <name>');
    return 1;
  }
  const name = args[0];
  const loaded = loadParsedDemo(name);
  if (loaded === null) return 1;
  if (loaded.problemLines.length > 0) {
    for (const line of loaded.problemLines) console.log(line);
    return 1;
  }
  let clipFileNames;
  try {
    clipFileNames = planNarration(loaded.parsed, name, process.cwd()).fileNames;
  } catch (error) {
    console.log(error instanceof Error ? error.message : 'push failed');
    return 1;
  }
  try {
    const result = pushDemos(process.cwd(), process.env, runCommand, name, clipFileNames);
    if (result.action === 'nothing-to-push') {
      console.log('nothing to push');
      return 0;
    }
    for (const file of result.files) console.log(file);
    return 0;
  } catch (error) {
    console.log(error instanceof Error ? error.message : 'push failed');
    return 1;
  }
}

function runDriver(args) {
  if (args.length !== 1) {
    console.error('usage: demo-video driver <name>');
    return 1;
  }
  const name = args[0];
  const loaded = loadParsedDemo(name);
  if (loaded === null) return 1;
  if (loaded.problemLines.length > 0) {
    for (const line of loaded.problemLines) console.log(line);
    return 1;
  }
  try {
    const { state } = startFromSavedDriver(process.cwd(), name);
    if (state === 'none') {
      console.log('no saved driver');
      return 0;
    }
    console.log(`Copied demos/${name}/driver.mjs to temp/demos/${name}/driver.mjs`);
    console.log(state === 'unchanged' ? 'script.md is unchanged since that driver was recorded' : 'script.md has changed since that driver was recorded');
    return 0;
  } catch (error) {
    console.log(error instanceof Error ? oneLine(error.message) : 'driver failed');
    return 1;
  }
}

function oneLine(text) {
  return String(text).replaceAll(/\s+/g, ' ').trim();
}

async function runRecord(args) {
  const usage = 'usage: demo-video record <name> (--log <server log> | --url <address>)';
  let name;
  let logPath;
  let urlAddress;
  let nameFollowsSeparator = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (nameFollowsSeparator) {
      name = argument;
      nameFollowsSeparator = false;
    } else if (argument === '--' && name === undefined) {
      nameFollowsSeparator = true;
    } else if (argument === '--log' || argument === '--url') {
      const value = args[index + 1];
      if (value === undefined) {
        console.error(usage);
        return 1;
      }
      index += 1;
      if (argument === '--log') logPath = value;
      else urlAddress = value;
    } else if (name === undefined) {
      name = argument;
    } else {
      console.error(usage);
      return 1;
    }
  }
  if (name === undefined) {
    console.error(usage);
    return 1;
  }
  if ((logPath === undefined) === (urlAddress === undefined)) {
    console.log('record needs exactly one of --log <server log> or --url <address>');
    return 1;
  }
  const loaded = loadParsedDemo(name);
  if (loaded === null) return 1;
  if (loaded.problemLines.length > 0) {
    for (const line of loaded.problemLines) console.log(line);
    return 1;
  }
  let clips;
  try {
    clips = planNarration(loaded.parsed, name, process.cwd()).clips;
  } catch (error) {
    console.log(error instanceof Error ? oneLine(error.message) : 'record failed');
    return 1;
  }
  const outputDirectory = path.join(process.cwd(), 'temp', 'demos', name);
  try {
    const take = await recordTake({
      outputDirectory,
      passages: loaded.parsed.passages,
      clips,
      driverPath: path.join(outputDirectory, 'driver.mjs'),
      logPath,
      url: urlAddress,
    });
    console.log(`Recorded take with ${logPath === undefined ? '--url' : '--log'}`);
    console.log(`Frames written: ${take.frames.length}`);
    console.log(`Take length: ${take.end - take.start} ms`);
    return 0;
  } catch (error) {
    const message = error instanceof Error ? oneLine(error.message) : 'record failed';
    const suffix = error instanceof Error && 'takePath' in error ? ` (take: temp/demos/${name}/take.json)` : '';
    console.log(`${message}${suffix}`);
    return 1;
  }
}

async function runAssemble(args) {
  if (args.length !== 1) {
    console.error('usage: demo-video assemble <name>');
    return 1;
  }
  const name = args[0];
  const loaded = loadParsedDemo(name);
  if (loaded === null) return 1;
  if (loaded.problemLines.length > 0) {
    for (const line of loaded.problemLines) console.log(line);
    return 1;
  }
  try {
    const result = await assembleDemo({ name, root: process.cwd(), parsed: loaded.parsed });
    const relative = path.relative(process.cwd(), result.outputPath).split(path.sep).join('/');
    console.log(`Assembled ${relative}`);
    console.log(`Duration: ${result.durationMs} ms`);
    return 0;
  } catch (error) {
    console.log(error instanceof Error ? oneLine(error.message) : 'assemble failed');
    return 1;
  }
}

function runRelease(args) {
  if (args.length !== 1) {
    console.error('usage: demo-video release <name>');
    return 1;
  }
  const name = args[0];
  const loaded = loadParsedDemo(name);
  if (loaded === null) return 1;
  if (loaded.problemLines.length > 0) {
    for (const line of loaded.problemLines) console.log(line);
    return 1;
  }
  try {
    const result = releaseDemo(process.cwd(), process.env, runCommand, name);
    console.log(result.url);
    return 0;
  } catch (error) {
    console.log(error instanceof Error ? oneLine(error.message) : 'release failed');
    return 1;
  }
}

const handlers = new Map([['check', runCheck], ['pull', runPull], ['narration', runNarration], ['push', runPush], ['driver', runDriver], ['record', runRecord], ['assemble', runAssemble], ['release', runRelease]]);

async function main(argv) {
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
  return await handler(args);
}

process.exitCode = await main(process.argv.slice(2));
