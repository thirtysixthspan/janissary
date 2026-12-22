import { describe, expect, it } from 'vitest';
import { TTS_PROVIDER_API_VERSION, TTS_PROVIDER_TIMEOUT_MS } from './contract.js';
import { TTS_FORMATS } from '../format.js';

describe('tts provider contract', () => {
  it('declares API version 1', () => {
    expect(TTS_PROVIDER_API_VERSION).toBe(1);
  });

  it('gives a synthesis a 300-second ceiling', () => {
    expect(TTS_PROVIDER_TIMEOUT_MS).toBe(300_000);
  });

  it('lists the provider-neutral formats wav then mp3', () => {
    expect(TTS_FORMATS).toEqual(['wav', 'mp3']);
  });
});
