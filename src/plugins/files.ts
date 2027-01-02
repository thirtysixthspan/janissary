import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { atomicWriteFile } from '../atomic-write.js';
import { humanSize } from '../openers/size.js';
import { containedAbsolute } from '../path-containment.js';
import type { TabPluginDeclaration, TabPluginResources, TabPluginServerCapabilities } from './api/index.js';

// Whether `candidate` is `root` itself or lies beneath it, by the host's one containment rule
// (`../path-containment.ts`): both are resolved first, so a path carrying `..` is compared on its
// real location rather than its written one, and a sibling directory whose name merely starts with
// the root's (`/repo-evil` beside `/repo`) is not accepted as inside it.
//
// An empty root means the project has not been established, so nothing is inside it — the answer a
// caller gets before it has a root to compare against, and the one place this differs from the
// shared rule. Published here rather than kept private because both the host and the plugins that
// ask it to open a file have to make this judgement, and the plugin import boundary permits a plugin
// to reach this module and nothing else of the host's.
export function isInsideRoot(root: string, candidate: string): boolean {
  if (root === '') return false;
  return containedAbsolute(root, candidate);
}

// The operations every file-backed tab plugin performs, composed once from the capability primitives
// the contract already supplies. Deliberately plain functions taking a capability object rather than
// capabilities of their own: the external helpers reach only `openExternally`, `note`, and
// `configuredViewer`; `fileTabPayload` registers through `TabPluginResources`, and
// `openOrRefreshFileTab` reaches `openOrFocusTab` and `updateTab` as well, passing those resources
// to its payload builder — so a plugin adopting the refresh helper must declare both of those too.
// Widening `TabPluginServerCapabilities` would still be an API change under §4 of the plugin
// guidelines that bought only composition a plugin can already write for itself.

// The size a tab shows for the file it holds. The dispatcher checks existence before it dispatches,
// so the fallback covers a race with deletion rather than an ordinary miss, and a plugin that hits
// it still gets a usable tab.
export function fileSize(file: string): string {
  try {
    return humanSize(statSync(file).size);
  } catch {
    return 'unknown';
  }
}

// The name/path/size/url record every file-backed tab payload starts from. Plugins spread this and
// add whatever fields their own payload carries beyond it — a schema version, a mode, a player.
export function fileTabPayload(file: string, resources: TabPluginResources): {
  name: string; path: string; size: string; url: string;
} {
  return { name: path.basename(file), path: file, size: fileSize(file), url: resources.registerFile(file) };
}

// A stamp of what a file held when a tab last showed it: its size, its modification time rounded
// to whole milliseconds, and its device and inode. The device and inode are what tell a same-size
// replacement apart from the file the tab showed: a replacement is a different file at the path.
// The change time is deliberately not recorded: permission and ownership changes, a rename away
// and back, and an access-time update when the file is read all move it without changing the
// bytes, so counting it would reload an unchanged file instead of only focusing its tab. An
// unreadable file has no stamp, so it can never trigger a refresh.
export type FileStamp = { size: number; modifiedMs: number; device: number; inode: number };

export function fileStamp(file: string): FileStamp | undefined {
  try {
    const stat = statSync(file);
    return {
      size: stat.size, modifiedMs: Math.round(stat.mtimeMs), device: stat.dev, inode: stat.ino,
    };
  } catch {
    return undefined;
  }
}

export function recordFileStamp(stamps: Map<string, FileStamp>, file: string): void {
  const stamp = fileStamp(file);
  if (stamp) stamps.set(file, stamp);
}

// Drop the stamp recorded for a tab that closed, keyed by the tab's instance key — for a
// file tab that is the file path its stamp was recorded under. This is the close-time
// counterpart of `recordFileStamp`: an adopter of `openOrRefreshFileTab` must wire its
// activation's `tabClosed` through this drop, or the closed tab's stamp lingers and a
// later tab for the same file can be judged against a version it never showed.
export function dropFileStamp(stamps: Map<string, FileStamp>, instanceKey: string): void {
  stamps.delete(instanceKey);
}

// Whether a recorded stamp still describes the file: the one place that defines when a stamp is
// unchanged, requiring every field `fileStamp` records to match. A missing stamp on either side is
// never the same file, so a caller decides for itself what an unreadable file means.
export function sameFileStamp(recorded: FileStamp | undefined, current: FileStamp | undefined): boolean {
  return recorded !== undefined && current !== undefined
    && recorded.size === current.size && recorded.modifiedMs === current.modifiedMs
    && recorded.device === current.device && recorded.inode === current.inode;
}

// Open or focus a file's tab, refreshing it when the file changed since the tab last showed it. The
// host runs the `openOrFocusTab` factory only when it creates the tab, so recording the stamp there
// marks creation exactly; an existing tab whose stamp differs — or that has none recorded — is
// updated once with a freshly built payload, which registers the file again under a new reference.
// An unchanged reopen builds no payload and registers nothing again. The adopter owns one more
// obligation: drop the stamp when the tab closes, by wiring the activation's `tabClosed` through
// `dropFileStamp(stamps, instanceKey)` — the helper records on creation and refresh but cannot
// observe the close itself.
export function openOrRefreshFileTab(
  file: string,
  capabilities: TabPluginServerCapabilities,
  stamps: Map<string, FileStamp>,
  buildPayload: (resources: TabPluginResources) => unknown,
): void {
  const current = fileStamp(file);
  let created = false;
  capabilities.openOrFocusTab(file, (resources) => {
    created = true;
    if (current) stamps.set(file, current);
    return { title: path.basename(file), payload: buildPayload(resources) };
  });
  if (created || !current) return;
  if (sameFileStamp(stamps.get(file), current)) return;
  stamps.set(file, current);
  capabilities.updateTab(file, (resources) => ({ payload: buildPayload(resources) }));
}

// Hand a file to the OS and report what happened. `viewer` names the kind of application in both
// messages — "audio player", "image viewer", "viewer".
export function openFileExternally(
  file: string, capabilities: TabPluginServerCapabilities, viewer: string,
): void {
  if (capabilities.openExternally(file)) {
    capabilities.note(`Opening ${path.basename(file)} in your default ${viewer}…`);
    return;
  }
  capabilities.note(`No ${viewer} available. The file is at ${file}`);
}

// The same hand-off, trying the application the user configured first and naming it in the
// confirmation. Separate from `openFileExternally` rather than a flag on it because the two are not
// interchangeable: this one calls `configuredViewer`, and the host disables a plugin that reaches
// for a capability its manifest never declared. A plugin picks the one matching what it asked for.
export function openFileInConfiguredViewer(
  file: string, capabilities: TabPluginServerCapabilities, viewer: string,
): void {
  const configured = capabilities.configuredViewer();
  if (configured && capabilities.openExternally(file, configured)) {
    capabilities.note(`Opening ${path.basename(file)} in ${configured}…`);
    return;
  }
  openFileExternally(file, capabilities, viewer);
}

// Whether a declaration serves a content type for this file — the question that separates a file the
// plugin can present inline from one it can only hand to an external application. An extension
// claimed so the row has an owner but served with nothing answers false, which is what routes it out
// to the OS. Read from the manifest, so the two answers can never drift apart.
export function servesContentType(declaration: TabPluginDeclaration, file: string): boolean {
  return declaration.fileExtensions[path.extname(file).toLowerCase()] !== undefined;
}

// The shape a JSON config file answers once it has been read, parsed, and decoded — the decoded
// value, or one line naming the file and what was wrong with it. The three failure wording shapes
// are the ones every such file already uses, so they are produced here once.
export type JsonConfigResult<T> = { value: T; problem?: undefined } | { value?: undefined; problem: string };

export function writeJsonConfigFile(filePath: string, content: string): void {
  atomicWriteFile(filePath, content);
}

// eslint-disable-next-line unicorn/no-non-function-verb-prefix -- `createMode` is a mode value, not a factory
export function replaceFileAtomically(filePath: string, content: Uint8Array, createMode?: number): void {
  atomicWriteFile(filePath, content, createMode);
}

// The read-and-decode core every JSON config file in a plugin shares: the launcher and the roles
// reader both read a file, guard the read and the parse into the same two canned lines, and hand the
// parsed value to a decoder of their own. Only the decoder and the wording for "this parsed but did
// not decode" differ, so those are the two parameters and the fallback policy — what to do when a
// file is unusable — stays with each caller, because the two do not agree on it.
//
// Published here rather than in a module of its own because this is the one host file module the
// plugin import boundary admits to a concrete plugin, alongside `../api/index.js`; a new host module would
// be unreachable from a plugin without widening that boundary.
export function readJsonConfigFile<T>(
  filePath: string,
  fileName: string,
  decode: (parsed: unknown, text: string) => T | undefined,
  unusable: string,
): JsonConfigResult<T> {
  let text: string;
  try {
    text = readFileSync(filePath, 'utf8');
  } catch {
    return { problem: `${fileName} could not be read at ${filePath}` };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { problem: `${fileName} is not valid JSON at ${filePath}` };
  }
  const value = decode(parsed, text);
  return value === undefined ? { problem: `${fileName} ${unusable} at ${filePath}` } : { value };
}

export type ProjectOrHomeSource = 'project' | 'home';

export type ProjectOrHomeAttempt<T> =
  | { ok: true; value: T }
  | { ok: false; problem: string };

export type ProjectOrHomeResult<T> =
  | { kind: 'chosen'; value: T; path: string; source: ProjectOrHomeSource; skippedProblem?: string }
  | { kind: 'none'; projectPath: string; homePath: string }
  | { kind: 'broken'; problem: string; path: string };

// The project-then-home lookup both whole-file JSON readers share: the project file replaces the
// home file when it exists, a file that does not decode falls back to the next candidate, only the
// first problem is remembered, and the last broken path is the one reported when every file is
// broken. Whether no file existing and every file broken are different outcomes is the caller's to
// decide — roles must not write its defaults over a damaged file — so both answers stay distinct
// here and the fallback wording stays with each caller.
export function readProjectOrHomeFile<T>(
  root: string,
  home: string,
  fileName: string,
  readOne: (filePath: string, source: ProjectOrHomeSource) => ProjectOrHomeAttempt<T>,
): ProjectOrHomeResult<T> {
  const projectPath = path.join(root, '.janissary', fileName);
  const homePath = path.join(home, '.janissary', fileName);
  const candidates: Array<{ path: string; source: ProjectOrHomeSource }> = [];
  if (existsSync(projectPath)) candidates.push({ path: projectPath, source: 'project' });
  if (existsSync(homePath)) candidates.push({ path: homePath, source: 'home' });
  let skippedProblem: string | undefined;
  let brokenPath = projectPath;
  for (const candidate of candidates) {
    const attempt = readOne(candidate.path, candidate.source);
    if (!attempt.ok) {
      skippedProblem ??= attempt.problem;
      brokenPath = candidate.path;
      continue;
    }
    if (skippedProblem === undefined) {
      return { kind: 'chosen', value: attempt.value, path: candidate.path, source: candidate.source };
    }
    return { kind: 'chosen', value: attempt.value, path: candidate.path, source: candidate.source, skippedProblem };
  }
  if (skippedProblem === undefined) return { kind: 'none', projectPath, homePath };
  return { kind: 'broken', problem: skippedProblem, path: brokenPath };
}
