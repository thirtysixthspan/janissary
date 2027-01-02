import { statSync } from 'node:fs';
import path from 'node:path';
import { errorCode, errorText } from '../../error-text.js';
import type { Managers } from '../../managers.js';
import { openerForExtension } from '../../openers/index.js';
import type { OpenContext } from '../../openers/types.js';
import type { TabPluginDeclaration } from '../../plugins/api/index.js';
import { tabPluginCatalog } from '../../plugins/catalog.js';
import { pluginFailureMessage } from '../../plugins/failure.js';
import { servesContentType } from '../../plugins/files.js';
import type { PluginCallOutcome } from '../../plugins/invoke.js';
import { FILE_CANCELLED } from './executor.js';

export const MEDIA_PLUGIN_IDS: readonly string[] = ['image', 'video', 'audio'];

export function isMediaFile(file: string): boolean {
  const opener = openerForExtension(path.extname(file));
  return opener !== undefined && MEDIA_PLUGIN_IDS.includes(opener.name);
}

function mediaDeclaration(file: string): TabPluginDeclaration | undefined {
  const opener = openerForExtension(path.extname(file));
  if (opener === undefined || !MEDIA_PLUGIN_IDS.includes(opener.name)) return undefined;
  return tabPluginCatalog.find((declaration) => declaration.id === opener.name);
}

export async function openMediaFile(
  managers: Managers, label: string, file: string,
): Promise<string | undefined> {
  const declaration = mediaDeclaration(file);
  if (declaration === undefined) return undefined;
  const name = path.basename(file);
  if (!servesContentType(declaration, file)) {
    return `open: ${name}: no in-app player for ${path.extname(file).toLowerCase()} files.`;
  }
  try {
    if (!statSync(file).isFile()) return `open: ${name}: not a media file.`;
  } catch (error) {
    const code = errorCode(error);
    if (code !== 'ENOENT' && code !== 'ENOTDIR') return `open: ${name}: not a media file.`;
  }
  const refusal: { text?: string } = {};
  let outcome: PluginCallOutcome<void> | undefined;
  let outcomePluginId = declaration.id;
  let thrown: unknown;
  let hasThrown = false;
  const context: OpenContext = {
    note: (text) => { refusal.text = text; },
    openEditorTab: (view) => managers.tab.openEditorTab(view),
    registerFile: (absPath) => managers.tab.registerFile(absPath),
    openExternally: () => false,
    runPluginOpener: async (pluginId, presentation, openerFile) => {
      outcomePluginId = pluginId;
      try {
        outcome = await managers.plugins.runOpenerResult(pluginId, presentation, openerFile, {
          label, command: `open ${file}`,
        });
      } catch (error) {
        thrown = error;
        hasThrown = true;
      }
    },
  };
  try {
    await managers.openFile.openResolved(label, file, context, { refuseMissing: true });
  } catch (error) {
    if (!hasThrown) {
      thrown = error;
      hasThrown = true;
    }
  }
  if (refusal.text !== undefined) return refusal.text;
  if (hasThrown) return errorText(thrown);
  if (outcome?.status === 'failed') return pluginFailureMessage(outcomePluginId, outcome.error);
  if (outcome?.status === 'rejected') return outcome.reason;
  if (outcome?.status === 'ok' && managers.tab.byLabel(label) === undefined) return FILE_CANCELLED;
  return undefined;
}
