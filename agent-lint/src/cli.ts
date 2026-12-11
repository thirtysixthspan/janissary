import { readFileSync, writeSync } from 'node:fs';
import { ruleRegistry } from './rule-registry.js';
import { runCli } from './run-cli.js';

process.exitCode = runCli(process.argv.slice(2), process.cwd(), ruleRegistry, {
  readFile: (absolutePath) => readFileSync(absolutePath, 'utf8'),
  writeOut: (line) => {
    writeSync(1, line);
  },
  writeErr: (line) => {
    writeSync(2, line);
  },
});
