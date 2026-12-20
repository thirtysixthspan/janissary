import { TabPluginRejection, type TabPluginOriginTab, type TabPluginResources, type TabPluginServerCapabilities } from '../api.js';
import { displayDirectory, resolveServedDirectory, serveArea } from './check-path.js';
import { parseServeArgument } from './parse-argument.js';
import { isServePort, type ServePayload } from './shared.js';

const SERVER_PROGRAM = 'python3';

let invocationCounter = 0;

// One tab per accepted `serve web`, even for a directory another server tab already serves.
function nextInstanceKey(): string {
  invocationCounter += 1;
  return `serve-${invocationCounter}`;
}

type ServerStart = {
  instanceKey: string;
  directory: string;
  display: string;
  port?: string;
  urlHost: string;
  workspace?: { dir: string; offline: boolean };
};

// Isolated mode (`-I`) keeps a module file planted in the served directory from running in place of
// one the server imports, and ignores `PYTHON*` variables: the directory is agent-writable.
export function serverArgs(directory: string, port: string | undefined): string[] {
  return ['-I', '-m', 'http.server', '--bind', '0.0.0.0', '--directory', directory, port ?? '0'];
}

function startServer(resources: TabPluginResources, start: ServerStart): ServePayload {
  const terminal = resources.spawnTerminal({
    cwd: start.directory,
    shell: SERVER_PROGRAM,
    args: serverArgs(start.directory, start.port),
    ...(start.workspace && { workspace: start.workspace }),
  });
  const port = start.port === undefined ? undefined : Number(start.port);
  return {
    instanceKey: start.instanceKey,
    ptyId: terminal.ptyId,
    cols: terminal.cols,
    rows: terminal.rows,
    directory: start.directory,
    displayDirectory: start.display,
    workspace: start.workspace !== undefined,
    urlHost: start.urlHost,
    ...(isServePort(port) && { port }),
  };
}

// `serve web [<path>] [--port <number>]`: checks the line, the origin, and the path, in that order,
// answering the first failure, then opens a tab whose terminal is the server itself. Success prints
// nothing: the new tab is the confirmation.
export function serveCommand(argument: string, capabilities: TabPluginServerCapabilities): void {
  const parsed = parseServeArgument(argument);
  if ('error' in parsed) capabilities.rejectRequest(parsed.error);
  const origin = capabilities.originTab();
  if (origin?.plugin !== 'shell') capabilities.rejectRequest('serve web can only be run from a shell tab.');
  launchServer(origin, parsed.path, capabilities, parsed.port);
}

export function serveFromNavigator(directory: string, capabilities: TabPluginServerCapabilities): void {
  const origin = capabilities.originTab();
  if (!origin) return;
  if (origin.provisioning || origin.workspace?.gone || (origin.remote && !origin.workspace?.dir)) {
    capabilities.notifyUser('Cannot serve this directory: the workspace is unavailable.');
    return;
  }
  try {
    launchServer(origin, directory, capabilities);
  } catch (error) {
    if (!(error instanceof TabPluginRejection)) throw error;
    capabilities.notifyUser(error.message);
  }
}

function launchServer(
  origin: NonNullable<TabPluginOriginTab>, target: string, capabilities: TabPluginServerCapabilities, port?: string,
): void {
  const area = serveArea(origin);
  const directory = resolveServedDirectory(origin, area, target);
  if (directory === undefined) {
    capabilities.rejectRequest(`Cannot serve ${target}: not a directory inside ${area.display}.`);
  }
  const instanceKey = nextInstanceKey();
  const workspace = origin.workspace && origin.workspace.dir !== ''
    ? { dir: origin.workspace.dir, offline: origin.workspace.offline ?? false }
    : undefined;
  const display = displayDirectory(area, directory);
  capabilities.launchTab(
    instanceKey,
    origin.remote ? { remote: { join: true } } : {},
    (resources, start) => ({
      title: start.label,
      payload: startServer(resources, {
        instanceKey, directory, display, urlHost: origin.remote ? start.host ?? origin.workspace?.host ?? '' : 'localhost',
        ...(port !== undefined && { port }),
        ...(workspace && { workspace: origin.remote ? { ...workspace, dir: start.workspaceDir ?? workspace.dir } : workspace }),
      }),
    }),
    () => {},
  );
}
