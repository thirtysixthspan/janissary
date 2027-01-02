import { describe, expect, it } from 'vitest';
import { isMediaFile, isMediaPluginId, playablePluginForExtension } from './index.js';

describe('playablePluginForExtension', () => {
  // Each plugin declares its own claimed types playable, so what `play` reaches is read off the
  // declaration rather than listed by the command that has to know about it.
  it.each([
    ['.cast', 'asciicast'],
    ['.mp4', 'video'],
    ['.mov', 'video'],
    ['.mp3', 'audio'],
    ['.flac', 'audio'],
  ])('answers the plugin that plays %s', (extension, plugin) => {
    expect(playablePluginForExtension(extension)).toBe(plugin);
  });

  it('matches the extension case-insensitively, as the registry does', () => {
    expect(playablePluginForExtension('.CAST')).toBe('asciicast');
    expect(playablePluginForExtension('.MP4')).toBe('video');
  });

  // An image viewer owns `.png` and plays nothing, so resolving to a plugin is not on its own enough:
  // a plugin declares its claimed types playable, and this plugin has not.
  it('answers undefined for a plugin-owned extension that is not playable', () => {
    expect(playablePluginForExtension('.png')).toBeUndefined();
    expect(playablePluginForExtension('.md')).toBeUndefined();
  });

  // The plain-text editor is a core opener rather than a plugin, so there is no declaration to ask.
  it('answers undefined for an extension a core opener claims', () => {
    expect(playablePluginForExtension('.txt')).toBeUndefined();
    expect(playablePluginForExtension('')).toBeUndefined();
  });
});

// The dispatch, the MCP file tools, `play` and the file navigator all ask this one registry
// whether a plugin is a media plugin and whether a file is media, so hand-listed cases pin the
// two answers to the same list: a plugin ruled media must have its files ruled media, and a
// non-media plugin — the playable asciicast plugin included — must have neither.
describe('media plugin agreement', () => {
  it.each([
    ['image', '/tmp/photo.png', true],
    ['video', '/tmp/clip.mp4', true],
    ['audio', '/tmp/song.mp3', true],
    ['editor', '/tmp/notes.txt', false],
    ['asciicast', '/tmp/session.cast', false],
    ['pdf', '/tmp/paper.pdf', false],
    ['markdown', '/tmp/readme.md', false],
    ['', '/tmp/Makefile', false],
  ] as const)('answers %s and %s as media=%s', (plugin, file, expected) => {
    expect(isMediaPluginId(plugin)).toBe(expected);
    expect(isMediaFile(file)).toBe(expected);
  });

  it.each([
    ['/tmp/PHOTO.PNG', true],
    ['/tmp/CLIP.MP4', true],
    ['/tmp/SONG.MP3', true],
    ['/tmp/SESSION.CAST', false],
  ])('decides %s as media=%s by its extension ignoring case', (file, expected) => {
    expect(isMediaFile(file)).toBe(expected);
  });

  it('answers an unknown plugin id as not media', () => {
    expect(isMediaPluginId('unknown-plugin')).toBe(false);
  });
});