export interface Player {
  playVideo(): void;
  pauseVideo(): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  getOptions(): string[];
  setOption(module: string, option: string, value: object): void;
  destroy(): void;
}

interface PlayerEvents {
  onReady(): void;
  onStateChange(event: { data: number }): void;
  onAutoplayBlocked(): void;
  onError(): void;
  onApiChange(): void;
}

export interface YouTubeApi {
  Player: new (frame: HTMLIFrameElement, options: { events: PlayerEvents }) => Player;
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoad: Promise<YouTubeApi> | undefined;

// The script announces itself through one global callback, so it is loaded once per page load. A
// failed load is forgotten, so the next video tries again.
export function loadApi(): Promise<YouTubeApi> {
  apiLoad ??= new Promise((resolve, reject) => {
    const fail = () => {
      apiLoad = undefined;
      // YouTube's script does nothing while this says that it is loading.
      window.YT = undefined;
      reject(new Error("YouTube's player script failed to load"));
    };
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.addEventListener("error", fail);
    script.addEventListener("load", () => {
      // The script has just added a second one, which holds the player itself.
      const playerScript = document.querySelector("#www-widgetapi-script");
      playerScript?.addEventListener("error", () => {
        playerScript.remove();
        fail();
      });
    });
    document.head.append(script);
  });
  return apiLoad;
}
