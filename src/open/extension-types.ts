import { tabPluginCatalog } from '../plugins/catalog.js';
import { pluginContentTypes } from '../plugins/opener-adapter.js';
import { pluginOpeners } from '../openers/index.js';

const MIME: Record<string, string> = {
  // Plugin claims come first so every core entry below overrides them. Accepted plugin claims only
  // prove that no core *opener* owns the extension, and this map also serves the web UI's own
  // assets — so core precedence has to hold uniformly rather than by where a line happens to sit.
  ...pluginContentTypes(tabPluginCatalog, pluginOpeners),
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.mp3': 'audio/mpeg',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.map': 'application/json',
  // Text types with their own registered MIME, served via the `/open/<id>` route (editor opener).
  '.mjs': 'text/javascript', '.cjs': 'text/javascript', '.xml': 'application/xml',
  '.csv': 'text/csv; charset=utf-8',
  // The rest of the editor opener's plain-text extensions all serve as text/plain.
  ...Object.fromEntries([
    '.txt', '.text', '.log', '.yaml', '.yml', '.toml', '.ini', '.conf', '.cfg', '.env',
    '.ts', '.tsx', '.jsx', '.py', '.rb', '.go', '.rs', '.c', '.h', '.cpp', '.hpp', '.java',
    '.sh', '.bash', '.zsh', '.sql',
  ].map((extension) => [extension, 'text/plain; charset=utf-8'])),
};

export function extensionContentType(extension: string): string {
  return MIME[extension] ?? 'application/octet-stream';
}
