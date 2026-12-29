import { fetchCaptions, type Cue } from "./captions.ts";
import { videos } from "./videos.ts";

declare const data: Record<string, Cue[]>;
export { data };

export default {
  async load(): Promise<Record<string, Cue[]>> {
    const entries = Object.entries(videos).map(
      async ([name, video]) => [name, await fetchCaptions(name, video.commit)] as const,
    );
    return Object.fromEntries(await Promise.all(entries));
  },
};
