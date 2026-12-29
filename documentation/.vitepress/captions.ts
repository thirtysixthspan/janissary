export interface Cue {
  /** Seconds from the start of the video. */
  start: number;
  end: number;
  text: string;
}

const TIMING = /^(\d+):(\d{2}):(\d{2}\.\d{3}) --> (\d+):(\d{2}):(\d{2}\.\d{3})$/;
const ATTEMPTS = 3;
const RETRY_DELAY_MS = 1000;

function toSeconds(hours: string, minutes: string, seconds: string): number {
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

/** Reads only the format `buildCaptions` writes, and throws on a block in any other. */
export function parseCaptions(source: string): Cue[] {
  const [header, ...blocks] = source.replaceAll("\r\n", "\n").trim().split(/\n{2,}/);
  const cues: Cue[] = [];
  if (header === "WEBVTT") {
    for (const block of blocks) {
      const [timing, ...lines] = block.split("\n");
      const match = TIMING.exec(timing);
      if (!match || lines.length === 0) throw new Error(`unreadable caption block starting "${timing}"`);
      cues.push({
        start: toSeconds(match[1], match[2], match[3]),
        end: toSeconds(match[4], match[5], match[6]),
        text: lines.join("\n"),
      });
    }
  }
  if (cues.length === 0) throw new Error("no captions found");
  return cues;
}

export function findCue(cues: Cue[], time: number): Cue | undefined {
  return cues.find((cue) => cue.start <= time && time < cue.end);
}

async function download(address: string, fetcher: typeof fetch): Promise<string> {
  const response = await fetcher(address);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}

function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  // Node reports every network failure as "fetch failed" and keeps the reason in `cause`.
  return error.cause instanceof Error ? `${error.message}: ${error.cause.message}` : error.message;
}

export async function fetchCaptions(
  name: string,
  commit: string,
  fetcher: typeof fetch = fetch,
  wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
): Promise<Cue[]> {
  const address = `https://raw.githubusercontent.com/thirtysixthspan/janissary-demos/${commit}/${name}/captions.vtt`;
  const fail = (error: unknown) =>
    new Error(`Captions for video "${name}" failed to load from ${address}: ${describeError(error)}`);
  let source: string | undefined;
  for (let attempt = 1; source === undefined; attempt += 1) {
    try {
      source = await download(address, fetcher);
    } catch (error) {
      if (attempt === ATTEMPTS) throw fail(error);
      await wait(RETRY_DELAY_MS);
    }
  }
  try {
    return parseCaptions(source);
  } catch (error) {
    throw fail(error);
  }
}
