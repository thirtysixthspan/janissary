import { useCallback } from 'react';
import type { FileNavigatorDetail } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';

export function useFileNavigatorIntents(client: JanusClient, index: number, label: string) {
  const sendCommand = useCallback((text: string) => {
    client.send({ method: 'command', params: { text } });
  }, [client]);

  const toggle = useCallback((path: string) => {
    client.send({ method: 'fileNavigatorToggle', params: { label, path } });
  }, [client, label]);

  const reroot = useCallback(() => {
    client.send({ method: 'fileNavigatorReroot', params: { label } });
  }, [client, label]);

  const rerootTo = useCallback((path: string) => {
    client.send({ method: 'fileNavigatorReroot', params: { label, path } });
  }, [client, label]);

  const setDock = useCallback((dock: 'left' | 'right' | null) => {
    client.send({ method: 'setDock', params: { index, dock } });
  }, [client, index]);

  const setDetail = useCallback((details: FileNavigatorDetail) => {
    client.send({ method: 'fileNavigatorSetDetail', params: { label, details } });
  }, [client, label]);

  const collapseAll = useCallback(() => {
    client.send({ method: 'fileNavigatorCollapseAll', params: { label } });
  }, [client, label]);

  const pull = useCallback(() => {
    client.send({ method: 'fileNavigatorPull', params: { label } });
  }, [client, label]);

  const commit = useCallback((message: string, paths: string[]) => {
    client.send({ method: 'fileNavigatorCommit', params: { label, message, paths } });
  }, [client, label]);

  const nothingToCommit = useCallback(() => {
    client.send({ method: 'fileNavigatorNothingToCommit', params: { label } });
  }, [client, label]);

  const openGithub = useCallback((githubUrl: string) => {
    sendCommand(`open ${githubUrl}`);
  }, [sendCommand]);

  return {
    sendCommand, toggle, reroot, rerootTo, setDock, setDetail, collapseAll, pull, commit,
    nothingToCommit, openGithub,
  };
}
