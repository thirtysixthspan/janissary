import {
  TAB_PLUGIN_API_VERSION,
  isTabPluginCapability,
  isTabPluginHostStateSlice,
  isTabPluginNotificationTopic,
  type TabPluginActivation,
  type TabPluginDeclaration,
  type TabPluginLoader,
} from './api/index.js';
import { settleInBackground } from '../background.js';

function validateDeclaration(declaration: TabPluginDeclaration): void {
  if (declaration.apiVersion !== TAB_PLUGIN_API_VERSION) {
    throw new Error(
      `requires tab plugin API ${declaration.apiVersion}; host provides ${TAB_PLUGIN_API_VERSION}`,
    );
  }
  if (!Number.isSafeInteger(declaration.payloadSchemaVersion) || declaration.payloadSchemaVersion < 1) {
    throw new Error('payload schema version must be a positive integer');
  }
  for (const capability of declaration.capabilities) {
    if (isTabPluginCapability(capability)) continue;
    throw new Error(`requests unknown capability "${capability}"`);
  }
  const topics = declaration.notifications ?? [];
  for (const topic of topics) {
    if (isTabPluginNotificationTopic(topic)) continue;
    throw new Error(`subscribes to unknown notification topic "${topic}"`);
  }
  const hostSlices = declaration.hostState ?? [];
  for (const slice of hostSlices) {
    if (isTabPluginHostStateSlice(slice)) continue;
    throw new Error(`requests unknown host state slice "${slice}"`);
  }
  // A chord id is compared against the application's own table by string, so a typo would be a claim
  // that can never fire. Refusing it here is the difference between a plugin that reports its own
  // mistake and one that silently loses a key binding.
  const chords = declaration.chords ?? [];
  for (const chord of chords) {
    if (chordIdPattern.test(chord)) continue;
    throw new Error(`claims malformed chord id "${chord}"`);
  }
  validateRecordingClaim(declaration);
}

// A claim to record this plugin's terminals describes something the plugin has to be able to start in
// the first place, so it is refused here rather than left silently unkept — a plugin whose declaration
// promises a recording and gets none is a plugin that believes it is being recorded and is not.
function validateRecordingClaim(declaration: TabPluginDeclaration): void {
  if (!declaration.recordsTerminal || declaration.spawnTerminal) return;
  throw new Error('records its terminals but does not ask to start them');
}

// Optional modifier groups enforce the fixed order `meta`, `ctrl`, `shift`, `alt` and allow each only
// once, followed by a lowercase key name — exactly the shape `eventChordId` writes.
const chordIdPattern = /^(?:meta\+)?(?:ctrl\+)?(?:shift\+)?(?:alt\+)?[a-z0-9]+$/u;

// A command claim with no handler is answered as a rejection when the command runs, because it has a
// caller and a transcript to answer into. A notification has neither, so a declaration naming a topic
// with nothing to deliver it to is caught here — the first moment the host holds the activation.
// A contributed selection action is caught in the same place and for the same reason: the navigator
// renders its label from the declaration alone, so an entry with nothing behind it would be offered
// to the user before anything could discover it does not run.
function validateActivation(
  declaration: TabPluginDeclaration,
  activation: TabPluginActivation,
): void {
  const topics = declaration.notifications ?? [];
  if (topics.length > 0 && !activation.notify) {
    throw new Error(`subscribes to "${topics.join('", "')}" but provides no notify handler`);
  }
  const selection = declaration.selectionAction;
  if (selection && !activation.selectionAction) {
    throw new Error(`contributes "${selection.label}" but provides no selectionAction handler`);
  }
  // And the default-menu entry, on the same terms: the menu draws its label from the declaration
  // alone, so an entry with nothing behind it would be offered before anything could discover it
  // does not run.
  if (declaration.defaultMenu && !activation.defaultMenuAction) {
    throw new Error(`contributes "${declaration.defaultMenu.label}" but provides no handler`);
  }
  // Same rule and same moment as the selection action above: `edit` dispatches by declaration alone,
  // so a plugin claiming the verb with nothing behind it would swallow the command before anything
  // could discover there is no handler — and the plain-text fallback would already be gone.
  if (declaration.editsOwnFiles && !activation.opener.edit) {
    throw new Error('contributes "edit" but provides no edit handler');
  }
  // Host state is pushed from the declaration alone, and a slice nothing consumes would leave the
  // plugin's payload permanently short of what it declared it wanted — caught here rather than
  // discovered as a window that never fills.
  const slices = declaration.hostState ?? [];
  if (slices.length > 0 && !activation.hostState) {
    throw new Error(`requests "${slices.join('", "')}" but provides no hostState handler`);
  }
}

export function disposePluginActivation(activation: TabPluginActivation): void {
  try {
    const disposal = activation.dispose?.();
    // Disposal is best effort once the host has retired this activation.
    if (disposal) settleInBackground(disposal, () => {});
  } catch {
    return;
  }
}

export async function activatePlugin(
  declaration: TabPluginDeclaration,
  loader: TabPluginLoader | undefined,
  timeoutMs: number,
): Promise<{ activation: TabPluginActivation; durationMs: number }> {
  validateDeclaration(declaration);
  if (!loader) throw new Error('has no server loader');

  const started = performance.now();
  const loading = (async () => {
    const module = await loader();
    return module.activate();
  })();
  const signal = AbortSignal.timeout(timeoutMs);
  let timedOut = false;
  const timeout = new Promise<never>((_resolve, reject) => {
    signal.addEventListener('abort', () => {
      timedOut = true;
      reject(new Error(`activation timed out after ${timeoutMs} ms`));
    }, { once: true });
  });

  try {
    const activation = await Promise.race([loading, timeout]);
    validateActivation(declaration, activation);
    return {
      activation,
      durationMs: Math.max(0, Math.round(performance.now() - started)),
    };
  } catch (error) {
    if (timedOut) {
      // The timeout was already reported. A late failure has no additional outcome.
      const disposeLate = async () => { disposePluginActivation(await loading); };
      settleInBackground(disposeLate(), () => {});
    }
    throw error;
  }
}
