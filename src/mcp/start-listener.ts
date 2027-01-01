import type { Server } from 'node:http';
import type { McpHttpHandler } from '@modelcontextprotocol/server';
import { reservePort, reserveReachablePort } from '../browser/e2e/ports.js';
import { readRolesListing } from '../commands/roles.js';
import type { Managers } from '../managers.js';
import type { ModelCatalog } from '../models/catalog-file.js';
import { tabIncarnation } from '../tab/runtime.js';
import { createLocalExecutor, createRunResourceReader } from './executor.js';
import type { ScopedBearers } from './guard.js';
import { createHandler } from './handler.js';
import { createMcpServer, MCP_HOST } from './listener.js';
import { hasErrorCode } from '../error-text.js';

// A freshly drawn port is only reserved in this process, so another process on the host can
// already hold it (a bound socket or an ephemeral allocation) between the draw and the bind.
// That collision is not the operator's chosen port, so the draw is released and another port is
// drawn, up to this many attempts. A configured port (saved or override) is never retried: a
// taken configured port stops the server, as the MCP server spec states.
const FRESH_PORT_BIND_ATTEMPTS = 16;

export type StartedListener = {
  server: Server;
  handler: McpHttpHandler;
  port: number;
  readCatalog: () => ModelCatalog;
  releasePort: () => void;
};

export type StartListenerOptions = {
  token: string;
  managers: Managers;
  scoped: ScopedBearers;
  configuredPort: number | undefined;
};

// The ingress identity is the scoped bearer's own live tab incarnation, resolved once here from the
// label the bearer was registered with. A label with no live tab resolves to no incarnation, so the
// delegation handler refuses it rather than falling back to the label.
function incarnationOf(managers: Managers): (label: string) => string | undefined {
  return (label) => {
    const tab = managers.tab.byLabel(label);
    return tab === undefined ? undefined : tabIncarnation(tab);
  };
}

function isAddressInUse(error: unknown): boolean {
  return hasErrorCode(error, 'EADDRINUSE');
}

async function bindOnce(
  port: number,
  token: string,
  managers: Managers,
  scoped: ScopedBearers,
): Promise<Omit<StartedListener, 'releasePort'>> {
  const readCatalog = () => managers.models.snapshot();
  const handler = createHandler(
    createLocalExecutor(managers),
    incarnationOf(managers),
    createRunResourceReader(managers),
    readCatalog,
    { read: async () => readRolesListing(managers) },
  );
  const server = createMcpServer(handler, token, scoped);
  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error) => { server.off('error', onError); reject(error); };
      server.once('error', onError);
      server.listen(port, MCP_HOST, () => { server.off('error', onError); resolve(); });
    });
  } catch (error) {
    try {
      await handler.close();
    } catch {
      // The bind error rethrown below is the failure; a close error adds nothing to it.
    }
    throw error;
  }
  const address = server.address();
  if (address === null || typeof address === 'string') {
    server.close();
    void handler.close();
    throw new Error('MCP listener has no address');
  }
  return { server, handler, port: address.port, readCatalog };
}

export async function startListener(
  { token, managers, scoped, configuredPort }: StartListenerOptions,
): Promise<StartedListener> {
  const attempts = configuredPort === undefined ? FRESH_PORT_BIND_ATTEMPTS : 1;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const chosen = configuredPort === undefined ? reserveReachablePort() : reservePort(configuredPort);
    try {
      const bound = await bindOnce(chosen.port, token, managers, scoped);
      return { ...bound, releasePort: chosen.release };
    } catch (error) {
      chosen.release();
      if (configuredPort !== undefined || attempt + 1 === attempts || !isAddressInUse(error)) throw error;
    }
  }
  throw new Error('MCP listener could not be bound to a free port');
}
