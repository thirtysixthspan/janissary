import { fetchCaptions, type Cue } from "./captions.ts";
import { videos } from "./videos.ts";

declare const data: Record<string, Cue[]>;
export { data };

async function loadCaptions(name: string, commit: string): Promise<Cue[]> {
  try {
    return await fetchCaptions(name, commit);
  } catch (error) {
    // The theme imports this data, so failing here would break every page of the dev server.
    // `vitepress build` always sets NODE_ENV to "production", so the docs build still fails.
    if (process.env.NODE_ENV !== "development") throw error;
    console.warn(`${(error as Error).message}. The video plays without captions until the dev server restarts.`);
    return [];
  }
}

export default {
  async load(): Promise<Record<string, Cue[]>> {
    const entries = Object.entries(videos).map(
      async ([name, video]) => [name, await loadCaptions(name, video.commit)] as const,
    );
    return Object.fromEntries(await Promise.all(entries));
  },
};
