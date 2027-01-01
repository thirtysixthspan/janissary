export interface Video {
  title: string;
  youtubeId: string;
  still: string;
  /** The `janissary-demos` commit whose `<name>/captions.vtt` matches the YouTube take. */
  commit: string;
}

export const videos: Record<string, Video> = {
  "work-an-issue": {
    title: "From Backlog Item to Pull Request with a Coding Agent",
    youtubeId: "aIdVwNr4Yaw",
    still: "/videos/work-an-issue.jpg",
    commit: "cadb47d5d50acbc1dd01a116241dcc892112b4e6",
  },
  "use-tabs": {
    title: "Work with Shells, Agents, Files and Web Pages in Tabs",
    youtubeId: "kJeE3SN2jGg",
    still: "/videos/use-tabs.jpg",
    commit: "57bf5579b6ae958a9e8adf71143c95e8cd1602d2",
  },
  "use-text-editor": {
    title: "Open, Edit and Rename Files in a Text Editor with AI Edits",
    youtubeId: "zHg0_7oDDHU",
    still: "/videos/use-text-editor.jpg",
    commit: "f2ff679eba5aca16e4ca658416e5fd58420b6811",
  },
  "use-database": {
    title:
      "Create a Database, Let an Agent Fill It, and Price Tacos from Their Ingredients",
    youtubeId: "U4sNH8XCBz4",
    still: "/videos/use-database.jpg",
    commit: "17009f38329f12ae79bcb84149b71b63f0eae4e7",
  },
  "use-agents": {
    title: "Run Three Coding Agents on One Taco Site at the Same Time",
    youtubeId: "kpMlkgt5JIc",
    still: "/videos/use-agents.jpg",
    commit: "f1437f05b6a893a120d81dc727cf432d00157d06",
  },
};

export function findVideo(name: string): Video {
  if (!Object.hasOwn(videos, name)) throw new Error(`No video named "${name}".`);
  return videos[name];
}
