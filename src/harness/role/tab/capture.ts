import type { Managers } from '../../../managers.js';
import type { RemoteAddress } from '../../../remote/address.js';
import type { HarnessTab } from '../../../tab/view/guards.js';
import { HarnessScreenReader, type ScreenCapture } from '../../screen.js';

export type RoleRemoteReader = { ptyId: string; reader: HarnessScreenReader };

type RoleCaptureSource = { remote?: RemoteAddress; remoteReader?: RoleRemoteReader };

type LocalScreenText = { latestScreenText: (label: string) => ScreenCapture | undefined };

// Remote tabs have no local reader, so the driver builds its own on the attempt's PTY id —
// rebuilt when the id changes from the placeholder channel's to the far harness's — fed by
// the same PTY data events the remote session publishes locally.
export function roleAttemptCapture(
  source: RoleCaptureSource,
  label: string,
  tab: HarnessTab,
  managers: Managers,
  opener: LocalScreenText,
): ScreenCapture | undefined {
  if (source.remote === undefined) return opener.latestScreenText(label);
  if (!tab.harness.ptyId) return undefined;
  if (source.remoteReader?.ptyId !== tab.harness.ptyId) {
    disposeRoleReader(source);
    const dims = managers.pty.spawnDimensions();
    source.remoteReader = { ptyId: tab.harness.ptyId, reader: new HarnessScreenReader(tab.harness.ptyId, dims.cols, dims.rows) };
  }
  return source.remoteReader.reader.latestCapture();
}

export function disposeRoleReader(source: RoleCaptureSource): void {
  source.remoteReader?.reader.dispose();
  source.remoteReader = undefined;
}
