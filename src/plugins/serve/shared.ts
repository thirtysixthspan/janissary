// The web server tab's payload and intent shapes. Import-free, because the client runs these guards
// through `@shared/plugins/serve/shared` and any import could pull NodeNext resolution into the
// browser graph.

export const SERVE_PAYLOAD_SCHEMA_VERSION = 1;

export type ServePayload = {
  instanceKey: string;
  // The terminal the server runs in, which the host owns and the client attaches to.
  ptyId: string;
  cols: number;
  rows: number;
  // The served directory as an absolute path, on the machine the server runs on.
  directory: string;
  // The same directory in the form the metadata row shows: `$workspace/<name>/…` or `$root/…`.
  displayDirectory: string;
  // Whether the server is confined to a workspace clone.
  workspace: boolean;
  // The host the URL names: `localhost`, or the remote target's host.
  urlHost: string;
  // The port the server listens on, once known: from `--port`, or from the server's startup line.
  port?: number;
  // Set once the server's own exit has been reported, so it is reported once.
  stopped?: true;
};

export type ServePortReport = { port: number };
export type ServeTerminalStatusRequest = { ptyId: string };
export type ServeTerminalStatus = { ptyId: string; running: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isServePort(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 65_535;
}

export function isServePayload(value: unknown): value is ServePayload {
  return isRecord(value)
    && typeof value.instanceKey === 'string'
    && typeof value.ptyId === 'string'
    && typeof value.cols === 'number'
    && typeof value.rows === 'number'
    && typeof value.directory === 'string'
    && typeof value.displayDirectory === 'string'
    && typeof value.workspace === 'boolean'
    && typeof value.urlHost === 'string'
    && (value.port === undefined || isServePort(value.port))
    && (value.stopped === undefined || value.stopped === true);
}

export function isEmptyServeIntent(value: unknown): value is undefined {
  return value === undefined || value === null;
}

export function isServePortReport(value: unknown): value is ServePortReport {
  return isRecord(value) && isServePort(value.port);
}

export function isServeTerminalStatusRequest(value: unknown): value is ServeTerminalStatusRequest {
  return isRecord(value) && typeof value.ptyId === 'string';
}

export function isServeTerminalStatus(value: unknown): value is ServeTerminalStatus {
  return isRecord(value) && typeof value.ptyId === 'string' && typeof value.running === 'boolean';
}

// The address the metadata row shows and the buttons open, or nothing while the port is unknown.
export function serveUrl(payload: Pick<ServePayload, 'urlHost' | 'port'>): string | undefined {
  return payload.port === undefined ? undefined : `http://${payload.urlHost}:${payload.port}`;
}

// The port the server's startup line `Serving HTTP on 0.0.0.0 port 8000 (http://0.0.0.0:8000/) ...`
// states. Only a line starting with `Serving` is read: `serve-web` starts every request and error log
// line with the client's address, so a request line a network client writes can never set the port.
export function reportedPort(line: string): number | undefined {
  const match = /^Serving\b.*\bport (\d+)/.exec(line);
  if (!match) return undefined;
  const port = Number(match[1]);
  return isServePort(port) ? port : undefined;
}
