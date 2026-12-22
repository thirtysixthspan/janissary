import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { availableCommands, getOutput } from './commands.js';
import { commands, findCommand } from './commands/index.js';
import { COMMAND_FORMS } from './commands/forms.js';
import { parseTabCommand } from './commands/parse-tab.js';
import { findPriorityConflicts } from './commands/priority.js';
import { listHelpPages } from './help-pages.js';
import { resolveCommand } from './resolve.js';
import { TTS_FILE_USAGE, TTS_TEXT_USAGE } from './tts/command.js';
import { WEB_FETCH_USAGE } from './web/fetch/command.js';
import { WEB_SEARCH_USAGE } from './web/search/command.js';

function helpText(): string {
  const result = getOutput('help');
  if (result.kind !== 'output') throw new Error('help did not classify as output');
  return result.text;
}

describe('availableCommands', () => {
  it('exposes conversations without the former chat command', () => {
    expect(availableCommands).toContain('conversations');
    expect(availableCommands).not.toContain('chat');
  });

  // Derived from the registry now. The hand-written list it replaced omitted these outright, which
  // is the drift that made a second list worth deleting rather than correcting.
  it.each([['open'], ['edit'], ['execute'], ['queue'], ['rename'], ['profile'], ['monitor'], ['tab'], ['theme']])(
    'includes %s, which the hand-written list omitted',
    (name) => { expect(availableCommands).toContain(name); },
  );

  it('still carries the one built-in that has no registry entry', () => {
    expect(availableCommands).toContain('help');
  });
});

describe('question command forms', () => {
  it('keeps the four single forms in order and adds the batch form', () => {
    expect(COMMAND_FORMS.question?.forms).toEqual([
      'question ask', 'question approve', 'question choose', 'question pick', 'question batch',
    ]);
  });

  it('resolves a typed batch to the question command', () => {
    expect(resolveCommand('question batch --id a ask "Q"')).toEqual({
      kind: 'app', name: 'question', cmd: 'question batch --id a ask "Q"',
    });
  });
});

// The registry's order is its dispatch priority. Each command declares the inputs it owns, and this
// replays `resolveCommand`'s first-fit walk over them: a command appended to the list whose `match`
// also accepts an earlier entry's input — or whose own input an earlier entry already claims —
// fails here rather than misrouting every session.
describe('command registry priority', () => {
  it('routes every declared sample to the command that declares it', () => {
    expect(findPriorityConflicts(commands)).toEqual([]);
  });

  it('has every registered command declare at least one sample', () => {
    expect(commands.filter((command) => command.samples.length === 0).map((c) => c.name)).toEqual([]);
  });

  // Every dispatcher looks a resolved name up through `findCommand`, so two entries sharing a name —
  // a built-in answering a longer form of a plugin command's word — each still get their own inputs,
  // whether the command was typed or arrived in a message.
  it('finds, for each declared sample, the entry that declares it rather than the first of its name', () => {
    const misses = commands.flatMap((command) => command.samples
      .filter((sample) => findCommand(command.name, sample) !== command)
      .map((sample) => `${command.name}: ${sample}`));
    expect(misses).toEqual([]);
    expect(new Set(commands.map((command) => command.name)).size).toBeLessThan(commands.length);
  });
});

// `findCommand` first looks for the entry that both carries the name and claims the input, then falls
// back to any entry of that name. The fallback is what a typed command reaches when the input has
// already been reshaped on its way in, and what an unknown name comes back empty for.
describe('findCommand fallback', () => {
  it('falls back to the entry of that name when no match claims the input', () => {
    const search = findCommand('search', '');
    expect(search?.name).toBe('search');
  });

  it('returns undefined for a name the registry does not carry', () => {
    expect(findCommand('no-such-command', '')).toBeUndefined();
  });
});

describe('hosts command routing', () => {
  it.each(['hosts', 'hosts list', 'hosts add Lab lab.local', 'hosts remove lab', 'hosts left'])(
    'routes %s to the hosts plugin command',
    (command) => { expect(resolveCommand(command)).toEqual({ kind: 'app', name: 'hosts', cmd: command }); },
  );
});

describe('execute command routing', () => {
  it('routes execute case-insensitively through the registry', () => {
    expect(resolveCommand('ExEcUtE deploy')).toEqual({ kind: 'app', name: 'execute', cmd: 'ExEcUtE deploy' });
  });
});

describe('scripts command routing', () => {
  it('routes scripts and scripts left to the scripts tab plugin', () => {
    expect(resolveCommand('scripts')).toEqual({ kind: 'app', name: 'scripts', cmd: 'scripts' });
    expect(resolveCommand('scripts left')).toEqual({ kind: 'app', name: 'scripts', cmd: 'scripts left' });
  });
});

describe('getOutput help pages', () => {
  function outputText(command: string): string {
    const result = getOutput(command);
    if (result.kind !== 'output') throw new Error(`${command} did not classify as output`);
    return result.text;
  }

  it('prints the command table for bare help and help commands', () => {
    const text = outputText('help commands');
    expect(helpText()).toBe(text);
    expect(text.startsWith('### Commands')).toBe(true);
    expect(text).toContain('`shell`');
    const queueRow = text.split('\n').find((line) => line.startsWith('| `queue` |'));
    expect(queueRow).toContain('Ctrl+E');
    expect(text).not.toContain('### Key Bindings');
    expect(text).not.toContain('### commands');
    expect(text).not.toContain('A command disabled in the Commands tab');
    expect(text.trimEnd().endsWith('|')).toBe(true);
  });

  it('prints the subagent page and its alphabetical commands row', () => {
    const text = outputText('help subagent');
    expect(text.startsWith('### subagent')).toBe(true);
    expect(text).toContain('`subagent --role <role> [--task <file.md>] [--context <text>]`');
    expect(text).toContain('`subagent {"role":"<role>","context":"<text>"}`');
    const row = outputText('help commands').split('\n').find((line) => line.startsWith('| `subagent` |'));
    if (!row) throw new Error('subagent command row is missing');
    expect(row).toContain('`subagent --role <role> [--task <file.md>] [--context <text>]`');
    const table = outputText('help commands');
    expect(table.indexOf('| `ssh` |')).toBeLessThan(table.indexOf('| `subagent` |'));
    expect(table.indexOf('| `subagent` |')).toBeLessThan(table.indexOf('| `syntax` |'));
  });

  it('keeps files detail modes in the parent row and view clauses in their own rows', () => {
    const rows = new Map(outputText('help commands').split('\n')
      .filter((line) => line.startsWith('| `'))
      .map((line) => [line.slice(3, line.indexOf('`', 3)), line]));
    const filesRow = rows.get('files');
    if (!filesRow) throw new Error('files command row is missing');

    for (const syntax of ['`with <name\\|size\\|modified\\|permissions>`', '(quote labels with spaces or quotes)']) {
      expect(filesRow).toContain(syntax);
    }
    for (const clause of ['expand', 'collapse', 'cursor', 'anchor', 'select']) {
      expect(rows.get(`files ${clause}`)).toContain(`\`files ${clause} <path>\``);
    }
  });

  it('escapes detail-mode separators in the files command table source', () => {
    const helpDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'help');
    const filesRow = readFileSync(path.join(helpDirectory, 'commands.md'), 'utf8')
      .split('\n')
      .find((line) => line.startsWith('| `files` |'));
    if (!filesRow) throw new Error('files command source row is missing');

    const descriptionStart = filesRow.indexOf(' | ', filesRow.indexOf('`') + 1) + 3;
    const description = filesRow.slice(descriptionStart, filesRow.lastIndexOf(' |'));
    expect(description).toContain('`with <name\\|size\\|modified\\|permissions>`');
    expect(description.replaceAll(String.raw`\|`, '')).not.toContain('|');
  });

  it('prints all key tables only from help keys', () => {
    const text = outputText('help keys');
    expect(text.startsWith('### Key Bindings')).toBe(true);
    expect(text).toContain('Ctrl+E');
    expect(text).toContain('Ctrl+G');
    expect(text).toContain('Shell tab controls');
    expect(text).toContain('Later arguments to `monitor` and `unmonitor` complete against tab labels and `group:<n>` selectors (`unmonitor` also offers `--all`).');
    expect(text).not.toMatch(/Later arguments[^.]*display titles/);
  });

  it('prints a matching command page, case-insensitively and after one leading slash', () => {
    expect(outputText('help shell').startsWith('### shell')).toBe(true);
    expect(outputText('help Profile')).toContain('### profile');
    expect(outputText('help /quit')).toContain('### quit');
  });

  it('prints the web command page with its usage line', () => {
    const text = outputText('help web');
    expect(text.startsWith('### web')).toBe(true);
    expect(text).toContain(WEB_SEARCH_USAGE);
    expect(text).toContain(WEB_FETCH_USAGE);
  });

  it('prints the tts command page with its usage lines', () => {
    const text = outputText('help tts');
    expect(text.startsWith('### tts')).toBe(true);
    expect(text).toContain(TTS_TEXT_USAGE);
    expect(text).toContain(TTS_FILE_USAGE);
    expect(text.indexOf('**Agent tool**')).toBeGreaterThan(-1);
    expect(text.indexOf('**Agent tool**')).toBeLessThan(text.indexOf('**Examples**'));
    expect(text).toContain('TTS: --play is not available to agents.');
    expect(outputText('help TTS')).toBe(text);
  });

  it('scopes the file page read notes to file read and leaves glob its own limit', () => {
    const text = outputText('help file');
    expect(text).toContain('For `file read`, `--offset` is the first line to print and defaults to 1, and `--limit` is the number of lines to print and defaults to 2000.');
    expect(text).toContain('`file glob` has its own flags and defaults under **Finding files**.');
    expect(text).toContain('`file read` prints each line with its line number.');
    expect(text).toContain('Each `file read` failure prints one line that names the path as you typed it:');
    expect(text).toContain('`--limit` sets how many paths to print, from 1 to 1000, and defaults to 100.');
    expect(text).not.toMatch(/^`--limit` is the number of lines to print/m);
  });

  it('documents the file patch section, usage line, and open-ended failure reasons', () => {
    const text = outputText('help file');
    expect(text).toContain('**Patching several files**');
    expect(text).toContain('`file patch <JSON>`');
    expect(text).toContain('Any other filesystem failure also appears as the reason');
    expect(text).toContain('Permission denied; check file and folder permissions, then try again');
    expect(text).toContain('The source or destination no longer exists; refresh the file navigator, then try again');
  });

  it('keeps the tab command page examples and usage aligned with the parser', () => {
    const text = outputText('help tab');
    const examples = [
      'tab focus bilal',
      'tab focus "review notes"',
      'tab move "review notes" 2',
      'tab pane janus right',
      'tab split "review notes"',
      'tab color "review notes" #FF8800',
      'tab group "review notes" scratch',
      'tab dock "review notes" left',
      'tab undock "review notes"',
    ];
    for (const example of examples) {
      expect(text).toContain(`\`${example}\``);
      expect(parseTabCommand(example)).not.toHaveProperty('error');
    }

    expect(text).toContain('A quote may begin in the middle of a token');
    expect(text).toContain('An arrangement that is already complete prints nothing and sends no state update.');
    for (const refusal of [
      'Cannot dock "<name>".',
      'Cannot group "<name>".',
      'Cannot move "<name>" to a pane.',
      'Cannot undock "<name>".',
    ]) expect(text).toContain(refusal);

    const focusUsage = 'Usage: tab focus <name>.';
    expect(parseTabCommand('tab focus review notes')).toEqual({ error: String.raw`Usage: tab focus \<name\>.` });
    expect(text).toContain(`\`tab focus review notes\` prints \`${focusUsage}\``);

    for (const usage of [
      focusUsage,
      'Usage: tab move <tab> <position>.',
      'Usage: tab pane <tab> left|right.',
      'Usage: tab split <tab>.',
      'Usage: tab color <tab> <#rrggbb>.',
      'Usage: tab group <tab> <id|name>.',
      'Usage: tab dock <tab> left|right.',
      'Usage: tab undock <tab>.',
      'Usage: tab focus|move|pane|split|color|group|dock|undock <tab> [argument].',
    ]) expect(text).toContain(usage);
  });

  it.each([
    ['help ../package', '../package'],
    ['help editor', 'editor'],
    ['help nosuch', 'nosuch'],
    ['help /nosuch', 'nosuch'],
    ['help //quit', '/quit'],
  ])('answers a missing page for %s with the exact help message', (command, name) => {
    expect(outputText(command)).toBe(`No help for "${name}". Type "help" for available commands.`);
  });

  it('lists the commands in alphabetical order by name', () => {
    const names = outputText('help commands')
      .split('\n')
      .flatMap((line) => {
        const cell = line.startsWith('| `') ? line.slice(3, line.indexOf('`', 3)) : undefined;
        return cell ? [cell.split(' ', 1)[0].toLowerCase()] : [];
      });
    expect(names.length).toBeGreaterThan(1);
    expect(names).toEqual(names.toSorted((left, right) => left.localeCompare(right)));
  });

  it('limits every command description in the table to 200 characters', () => {
    const descriptions = outputText('help commands')
      .split('\n')
      .filter((line) => line.startsWith('| `'))
      .map((line) => {
        const separator = line.indexOf(' | ', line.indexOf('`') + 1);
        return line.slice(separator + 3, line.lastIndexOf(' |'));
      });

    expect(descriptions.length).toBeGreaterThan(1);
    expect(descriptions.filter((description) => description.length > 200)).toEqual([]);
  });

  it('gives each fixed subcommand form its own row in the commands table', () => {
    const rows = new Map(outputText('help commands').split('\n')
      .filter((line) => line.startsWith('| `'))
      .map((line) => [line.slice(3, line.indexOf('`', 3)), line]));
    const forms: Record<string, string[]> = {
      file: ['file read', 'file glob', 'file grep', 'file write', 'file edit', 'file patch'],
      tab: ['tab focus', 'tab move', 'tab pane', 'tab split', 'tab color', 'tab group', 'tab dock', 'tab undock'],
      browser: ['browser open', 'browser goto', 'browser content', 'browser eval', 'browser shot'],
      web: ['web search', 'web fetch'],
      tts: ['tts text', 'tts file'],
      layout: ['layout window', 'layout sidebar', 'layout split', 'layout reporting', 'layout show'],
      question: ['question ask', 'question approve', 'question choose', 'question pick', 'question batch'],
      commands: ['commands enable', 'commands disable'],
      files: ['files expand', 'files collapse', 'files cursor', 'files anchor', 'files select'],
      roles: ['roles list'],
    };

    for (const [parent, subcommands] of Object.entries(forms)) {
      const parentRow = rows.get(parent);
      if (!parentRow) throw new Error(`${parent} command row is missing`);
      for (const form of subcommands) {
        const formRow = rows.get(form);
        if (!formRow) throw new Error(`${form} command row is missing`);
        expect(formRow).toContain(`\`${form}`);
        expect(parentRow).not.toContain(`\`${form}`);
      }
    }
  });

  it('has a help page for each command row and no orphan command pages', () => {
    const commandNames = [...new Set(outputText('help commands')
      .split('\n')
      .flatMap((line) => {
        const cell = line.startsWith('| `') ? line.slice(3, line.indexOf('`', 3)) : undefined;
        return cell ? [cell.split(' ', 1)[0].toLowerCase()] : [];
      })
      .filter((name) => name !== 'commands'))];
    const helpDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'help');
    const pages = listHelpPages(helpDirectory).filter((page) => !['commands', 'keys'].includes(page));

    expect(pages.toSorted((left, right) => left.localeCompare(right))).toEqual(
      commandNames.toSorted((left, right) => left.localeCompare(right)),
    );
  });

  it('leaves a word that only starts with help unknown', () => {
    expect(getOutput('helper').kind).toBe('unknown');
  });
});
