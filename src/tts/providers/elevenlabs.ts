import { ProviderRequestError, type ProviderCapability } from '../../provider-attempts/contract.js';
import type { TtsFormat } from '../format.js';
import type { TtsProvider, TtsSynthesisRequest, TtsVoice } from './contract.js';
import { ELEVENLABS_API_ORIGIN, elevenlabsRequest, readBody } from './elevenlabs-request.js';
import { resolveVoiceId } from './elevenlabs-voices.js';

export const ELEVENLABS_DEFAULT_MODEL = 'eleven_multilingual_v2';

export const ELEVENLABS_DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb';

const OUTPUT_FORMATS: Record<TtsFormat, string> = {
  wav: 'wav_24000',
  mp3: 'mp3_44100_128',
};

const NOT_ONE_SEGMENT: ReadonlySet<string> = new Set(['', '.', '..']);

export const provider = {
  async synthesize(request: TtsSynthesisRequest, capability: ProviderCapability): Promise<Uint8Array> {
    const segment = voicePathSegment(await pickVoiceId(request.voice, capability));
    const url = new URL(`/v1/text-to-speech/${segment}`, ELEVENLABS_API_ORIGIN);
    url.searchParams.set('output_format', OUTPUT_FORMATS[request.format]);
    const response = await elevenlabsRequest(capability, url.href, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: request.text,
        model_id: request.model ?? ELEVENLABS_DEFAULT_MODEL,
      }),
    });
    const buffer = await readBody(capability, response, (r) => r.arrayBuffer());
    return new Uint8Array(buffer);
  },
} satisfies TtsProvider;

async function pickVoiceId(voice: TtsVoice | undefined, capability: ProviderCapability): Promise<string> {
  if (voice === undefined) return ELEVENLABS_DEFAULT_VOICE_ID;
  if ('id' in voice) return voice.id;
  return resolveVoiceId(voice.name, capability);
}

function voicePathSegment(voiceId: string): string {
  if (NOT_ONE_SEGMENT.has(voiceId)) {
    throw new ProviderRequestError(`invalid voice id "${voiceId}"`);
  }
  return encodeURIComponent(voiceId);
}
