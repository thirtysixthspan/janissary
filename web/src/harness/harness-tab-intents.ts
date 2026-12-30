import type { AcpRef } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';

// Which transcript RPC the metadata row's clipboard button sends. Supplied by the caller rather
// than decided here: tabs and harness tabs open different transcripts, and branching on that
// would give this module knowledge of the tabs that use it.
export type TranscriptMethod = 'openTranscriptFileFor';

export type AgentTabIntents = {
  onOpenFileNavigator: () => void;
  onLaunchShellHere: () => void;
  onOpenTranscript: () => void;
  // Set only on a workspaced tab: the metadata row's diff button, which opens the diff tab on this
  // tab's own workspace.
  onOpenDiffHere?: () => void;
  onOpenAcpTranscript: (acpRef: AcpRef) => void;
  // Only on a tab that has a recording, because it is the metadata row's own signal that there is
  // one: the row draws its flag inert when this is absent and pressable when it is set, so the two
  // cannot disagree. An tab never has one and so never sends it.
  onOpenRecording?: () => void;
  // Only on a tab whose server-owned view says it retains a store: that is the fact the metadata
  // row reads to draw the Memory flag as a control rather than a picture.
  onOpenMemory?: () => void;
};

export function harnessTabIntents(
  client: JanusClient,
  label: string,
  transcriptMethod: TranscriptMethod,
  recording?: string,
  workspaced?: boolean,
  memoryOpenable?: boolean,
): AgentTabIntents {
  return {
    onOpenFileNavigator: () => client.send({ method: 'openFileNavigatorFor', params: { label } }),
    onLaunchShellHere: () => client.send({ method: 'launchShellFor', params: { label } }),
    ...(workspaced && {
      onOpenDiffHere: () => client.send({ method: 'openDiffFor', params: { label } }),
    }),
    onOpenTranscript: () => client.send({ method: transcriptMethod, params: { label } }),
    onOpenAcpTranscript: (acpRef) => client.send({ method: 'openAcpTranscript', params: { acpRef } }),
    ...(recording !== undefined && {
      onOpenRecording: () => client.send({ method: 'openRecordingFor', params: { label } }),
    }),
    ...(memoryOpenable && {
      onOpenMemory: () => client.send({ method: 'openMemoryFor', params: { label } }),
    }),
  };
}
