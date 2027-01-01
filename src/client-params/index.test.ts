import { describe, expect, it } from 'vitest';
import { CLIENT_METHOD_CONTRACTS } from '../client/message.js';
import { CLIENT_PARAMS_DECODERS, clientParamsValid } from './index.js';
import type { ClientMessage } from '../protocol.js';

// The six methods declaring `params: Record<string, never>`; their dispatch arms read nothing.
const NO_PARAMS_METHODS = [
  'init', 'closeHarnessLaunch',
  'projectFiles', 'editorPersonas', 'closeScheduleLaunch', 'revealNotifications',
] as const;

describe('the client params decoder table', () => {
  // A domain table does not report a missing method, since its `RpcCall` union is derived from it.
  // This checks at run time that the assembled table and the contracts name the same methods.
  it('holds exactly one decoder per contracted method', () => {
    const byName = (a: string, b: string) => a.localeCompare(b);
    expect(Object.keys(CLIENT_PARAMS_DECODERS).toSorted(byName))
      .toEqual(Object.keys(CLIENT_METHOD_CONTRACTS).toSorted(byName));
  });

  it.each(NO_PARAMS_METHODS)('accepts any object for %s, which reads no params', (method) => {
    expect(clientParamsValid(method, {})).toBe(true);
    expect(clientParamsValid(method, { stray: 1 })).toBe(true);
  });

  // A decoder answers "is every field the dispatcher reads of its declared type", not "is this
  // object exactly this shape" — a client one version ahead must still be able to talk.
  it('accepts an extra unknown key alongside well-typed fields', () => {
    expect(clientParamsValid('renameTab', { index: 0, title: 'one', future: true })).toBe(true);
  });

  // The four whose params outlive the call: they are stored, saved into a profile, or written to
  // disk, so a wrong type here is what surfaces later as an unloadable profile or a bad write.
  it.each([
    ['reportLayout', { sidebarLeft: 240, sidebarRight: 300, tabAreaPct: 62.5, splitPct: 50 }, { sidebarLeft: '240', sidebarRight: 300, tabAreaPct: 62.5, splitPct: 50 }],
    ['saveFile', { url: '/open/1', content: 'x' }, { url: '/open/1', content: 7 }],
    ['editorSync', { url: '/open/1', content: '' }, { url: null, content: '' }],
    ['renameTab', { index: 2, title: 'one' }, { index: '2', title: 'one' }],
  ] as Array<[ClientMessage['method'], Record<string, unknown>, Record<string, unknown>]>)(
    'accepts well-typed %s params and rejects a mistyped field',
    (method, valid, invalid) => {
      expect(clientParamsValid(method, valid)).toBe(true);
      expect(clientParamsValid(method, invalid)).toBe(false);
    },
  );

  // Where the declared type *is* a literal union, checking the type means checking membership.
  it.each([
    ['moveTab', { dir: 1 }, { dir: 2 }],
    ['setDock', { index: 0, dock: 'left' }, { index: 0, dock: 'top' }],
    ['fileNavigatorSetDetail', { label: 'files', details: 'size' }, { label: 'files', details: 'owner' }],
    ['fileNavigatorOpen', { label: 'files', relPath: 'a', command: 'edit' }, { label: 'files', relPath: 'a', command: 'launch' }],
    ['pasteFileNavigatorItems', { label: 'files', sources: [], destinationPath: '.', mode: 'cut' }, { label: 'files', sources: [], destinationPath: '.', mode: 'move' }],
  ] as Array<[ClientMessage['method'], Record<string, unknown>, Record<string, unknown>]>)(
    'holds %s to the values its literal union declares',
    (method, valid, invalid) => {
      expect(clientParamsValid(method, valid)).toBe(true);
      expect(clientParamsValid(method, invalid)).toBe(false);
    },
  );

  it('treats an omitted optional field as present and a mistyped one as not', () => {
    expect(clientParamsValid('fileNavigatorReroot', { label: 'files' })).toBe(true);
    expect(clientParamsValid('fileNavigatorReroot', { label: 'files', path: '..' })).toBe(true);
    expect(clientParamsValid('fileNavigatorReroot', { label: 'files', path: 3 })).toBe(false);
    expect(clientParamsValid('undoFileNavigatorItem', { label: 'files', overwrite: 'yes' })).toBe(false);
  });
});
