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
import { FILE_CANCELLED } from './cancelled.js';

export const MEDIA_PLUGIN_IDS: readonly string[] = ['image', 'video', 'audio'];

export function isMediaFile(file: string): boolean {
  return mediaDeclaration(file) !== undefined;
}

function mediaDeclaration(file: string): TabPluginDeclaration | undefined {
  const opener = openerForExtension(path.extname(file));
  if (opener === undefined || !MEDIA_PLUGIN_IDS.includes(opener.name)) return undefined;
  return tabPluginCatalog.find((declaration) => declaration.id === opener.name);
}

function notMediaFileRefusal(file: string): string {
  return `open: ${path.basename(file)}: not a media file.`;
}

export function unresolvableMediaRefusal(file: string): string | undefined {
  if (!isMediaFile(file)) return undefined;
  const unplayable = unplayableMediaRefusal(file);
  if (unplayable !== undefined) return unplayable;
  return notMediaFileRefusal(file);
}

export function unplayableMediaRefusal(file: string): string | undefined {
  const declaration = mediaDeclaration(file);
  if (declaration === undefined || servesContentType(declaration, file)) return undefined;
  return `open: ${path.basename(file)}: no in-app player for ${path.extname(file).toLowerCase()} files.`;
}

export async function openMediaFile(
  managers: Managers, label: string, file: string, signal?: AbortSignal,
): Promise<string | undefined> {
  const declaration = mediaDeclaration(file);
  if (declaration === undefined) return undefined;
  if (signal?.aborted) return FILE_CANCELLED;
  const unplayable = unplayableMediaRefusal(file);
  if (unplayable !== undefined) return unplayable;
  try {
    if (!statSync(file).isFile()) return notMediaFileRefusal(file);
  } catch (error) {
    const code = errorCode(error);
    if (code !== 'ENOENT' && code !== 'ENOTDIR') return notMediaFileRefusal(file);
  }
  const refusal: { text?: string } = {};
  let outcome: PluginCallOutcome<void> | undefined;
  let outcomePluginId = declaration.id;
  let failure: { error: unknown } | undefined;
  const context: OpenContext = {
    note: (text) => { refusal.text = text; },
    openEditorTab: (view) => managers.tab.openEditorTab(view),
    registerFile: (absPath) => managers.tab.registerFile(absPath),
    openExternally: () => false,
    runPluginOpener: async (pluginId, presentation, openerFile) => {
      if (signal?.aborted) { refusal.text = FILE_CANCELLED; return; }
      outcomePluginId = pluginId;
      try {
        outcome = await managers.plugins.runOpenerResult(pluginId, presentation, openerFile, {
          label, command: `open ${file}`,
        }, signal);
      } catch (error) {
        failure = { error };
      }
    },
  };
  try {
    await managers.openFile.openResolved(label, file, context, { refuseMissing: true });
  } catch (error) {
    failure ??= { error };
  }
  return mappedRefusal(refusal, failure, outcome, outcomePluginId, signal, managers.tab.byLabel(label) === undefined);
}

function mappedRefusal(
  refusal: { text?: string },
  failure: { error: unknown } | undefined,
  outcome: PluginCallOutcome<void> | undefined,
  outcomePluginId: string,
  signal: AbortSignal | undefined,
  callingTabGone: boolean,
): string | undefined {
  if (refusal.text !== undefined) return refusal.text;
  if (failure !== undefined) return errorText(failure.error);
  if (outcome?.status === 'failed') return pluginFailureMessage(outcomePluginId, outcome.error);
  if (signal?.aborted) return FILE_CANCELLED;
  if (outcome?.status === 'rejected') return outcome.reason;
  if (outcome?.status === 'ok' && callingTabGone) return FILE_CANCELLED;
  return undefined;
}
