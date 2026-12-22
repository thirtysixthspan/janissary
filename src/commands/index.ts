import type { Command } from './types.js';
import { command as shell } from './shell.js';
import { command as next } from './next.js';
import { command as ask } from './ask.js';
import { command as askReset } from './ask-reset.js';
import { command as tell } from './tell.js';
import { command as tellReset } from './tell-reset.js';
import { command as subagent } from './subagent.js';
import { command as agent } from './agent.js';
import { command as database } from './db.js';
import { command as browser } from './browser.js';
import { command as clear } from './clear.js';
import { command as hist } from './hist.js';
import { command as clipboard } from './clipboard.js';
import { command as close } from './close.js';
import { command as quit } from './quit.js';
import { command as schedule } from './schedule.js';
import { command as harness } from './harness.js';
import { command as ssh } from './ssh.js';
import { command as profile } from './profile.js';
import { command as open } from './open.js';
import { command as play } from './play.js';
import { command as edit } from './edit.js';
import { command as execute } from './execute.js';
import { command as create } from './create.js';
import { command as send } from './send.js';
import { command as queue } from './queue.js';
import { command as rename } from './rename.js';
import { command as search } from './search.js';
import { command as file } from './file.js';
import { command as files } from './files.js';
import { command as web } from './web.js';
import { command as tts } from './tts.js';
import { command as notifications } from './notifications.js';
import { command as notify } from './notify.js';
import { command as syntax } from './syntax.js';
import { command as theme } from './theme.js';
import { command as tasks } from './tasks.js';
import { command as tab } from './tab.js';
import { command as layout } from './layout.js';
import { command as question } from './question.js';
import { command as mcp } from './mcp.js';
import { command as memory } from './memory.js';
import { monitor, unmonitor, monitors } from './monitor.js';
import { command as plugins } from './plugins.js';
import { command as roles } from './roles.js';
import { tabPluginCatalog } from '../plugins/catalog.js';
import { claimPluginCommands } from '../plugins/command-adapter.js';

export const coreCommands: Command[] = [
  shell,
  next,
  askReset,
  tellReset,
  agent,
  ask,
  tell,
  subagent,
  database,
  browser,
  clear,
  hist,
  clipboard,
  close,
  quit,
  schedule,
  // Order here is priority: reset matches must come before their prompt command. Each command's
  // `samples` declares the inputs it claims, and `../commands.test.ts` checks this order for shadowing.
  harness,
  ssh,
  profile,
  open,
  play,
  edit,
  execute,
  create,
  send,
  queue,
  rename,
  search,
  file,
  files,
  web,
  tts,
  notifications,
  notify,
  syntax,
  theme,
  tasks,
  tab,
  layout,
  question,
  mcp,
  memory,
  plugins,
  roles,
  monitors,
  monitor,
  unmonitor,
];

export const pluginCommandClaims = claimPluginCommands(tabPluginCatalog, coreCommands);

export const commands: Command[] = [
  ...coreCommands,
  ...pluginCommandClaims.map((claim) => claim.command),
];

// The entry to run for a command `resolveCommand` named. It picked the name by walking `match` in
// order, so the entry is the one that matches the input — not merely the first with this name. A
// plugin command and a built-in can share a name when the built-in answers only to a longer form of
// it, as the transcript search and the search tab both answer to `search`: a bare `search` must reach
// the plugin, and only a match-based lookup can tell the two apart. Every dispatcher — the command
// bar and a messaged command alike — looks commands up here, so the two can never pick differently.
export function findCommand(name: string, input: string): Command | undefined {
  return commands.find((entry) => entry.name === name && entry.match(input))
    ?? commands.find((entry) => entry.name === name);
}
