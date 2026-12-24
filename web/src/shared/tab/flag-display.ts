import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { workspacedIcon, autoPermitIcon, autoResumeIcon, keepAliveIcon, browserIcon, mcpIcon, memoryIcon, syncIcon, recordingIcon } from '../icons';

// `className` marks a flag drawn differently from the row's own: `tab-flag--active` highlights green
// a workspace that has landed, an auto-approve that has cleared a prompt (`autoApproved`), an
// auto-resume waiting to be typed in (`autoResuming`), and a browser running behind the tab's
// endpoint (`browserInUse`); `memory` lights the green brain for a ready local store or a harness with
// no retained local id. `memoryOpen` is the lit button that opens a local store; the server projects
// `memoryAbsent` for the muted, inert absent state, while the client reserves the muted, inert
// `memoryDisconnected` display for a disconnected store, which a remote harness projects while detached. `provisioning` spins its icon in the
// workspace flag's place while the tab's workspace is still being cloned.
// Auto-resume draws its own glyph rather than auto-approve's bolt: the two can sit in one metadata
// row at once, and two identical icons with different tooltips read as one flag seen twice.
//
// `pressable` marks the recording flag as a control rather than a picture. It is set here, once,
// because "this flag opens something" is a fact about the flag, and both rows that draw it — the
// host's own and the shell plugin's — have to agree: a flag one row makes pressable and the other
// does not is the kind of difference nobody notices until a click does nothing.
export const tabFlagDisplay: Record<string, {
  icon: IconDefinition;
  label: string;
  className?: string;
  pressable?: boolean;
}> = {
  provisioning: { icon: syncIcon, label: 'Provisioning workspace', className: 'tab-flag--provisioning' },
  workspaced: { icon: workspacedIcon, label: 'Workspaced', className: 'tab-flag--active' },
  autoApprove: { icon: autoPermitIcon, label: 'Auto-permitting' },
  autoApproved: { icon: autoPermitIcon, label: 'Auto-approval', className: 'tab-flag--active' },
  autoResume: { icon: autoResumeIcon, label: 'Auto-resume' },
  autoResuming: { icon: autoResumeIcon, label: 'Auto-resuming', className: 'tab-flag--active' },
  keepAlive: { icon: keepAliveIcon, label: 'Keep-alive' },
  keepAliveActive: { icon: keepAliveIcon, label: 'Keep-alive', className: 'tab-flag--active' },
  browser: { icon: browserIcon, label: 'E2E browser' },
  browserInUse: { icon: browserIcon, label: 'E2E browser in use', className: 'tab-flag--active' },
  mcp: { icon: mcpIcon, label: 'MCP server' },
  mcpInUse: { icon: mcpIcon, label: 'MCP server in use', className: 'tab-flag--active' },
  memory: { icon: memoryIcon, label: 'Memory', className: 'tab-flag--active' },
  memoryOpen: { icon: memoryIcon, label: 'Open memory store', className: 'tab-flag--active' },
  memoryAbsent: { icon: memoryIcon, label: 'Memory store has not been created yet.' },
  memoryDisconnected: { icon: memoryIcon, label: 'Connect to the harness to open its memory store.' },
  recording: { icon: recordingIcon, label: 'recording', pressable: true },
  recordingOff: { icon: recordingIcon, label: 'not recording' },
};