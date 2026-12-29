import { findCue, type Cue } from "./captions.ts";

interface Player {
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

interface YouTubeApi {
  Player: new (frame: HTMLIFrameElement, options: { events: PlayerEvents }) => Player;
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface VideoOptions {
  element: HTMLElement;
  youtubeId: string;
  title: string;
  cues: Cue[];
  /** A muted start is an autoplay: it waits until half of the element is visible. */
  muted: boolean;
  focus: boolean;
  onCaption(text: string): void;
  /** The frame is gone, because the video ended or an autoplay failed. */
  onOver(hadFocus: boolean): void;
}

const ENDED = 0;
const PLAYING = 1;
const PAUSED = 2;
const BUFFERING = 3;
const CAPTION_INTERVAL_MS = 250;
const VISIBLE_RATIO = 0.5;
const CAPTIONS_OFF_WINDOW_MS = 2000;

let apiLoad: Promise<YouTubeApi> | undefined;
/** Pauses the video that played last, so that two never play over each other. */
let pauseLastPlayed: (() => void) | undefined;

// The script announces itself through one global callback, so it is loaded once per page load. A
// failed load is forgotten, so the next video tries again.
function loadApi(): Promise<YouTubeApi> {
  apiLoad ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.addEventListener("error", () => {
      apiLoad = undefined;
      reject(new Error("YouTube's player script failed to load"));
    });
    document.head.append(script);
  });
  return apiLoad;
}

function createFrame({ youtubeId, title, muted }: VideoOptions): HTMLIFrameElement {
  const parameters = new URLSearchParams({
    autoplay: "1",
    playsinline: "1",
    enablejsapi: "1",
    origin: location.origin,
  });
  if (muted) parameters.set("mute", "1");
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.setAttribute("allow", "autoplay");
  frame.setAttribute("allowfullscreen", "");
  // YouTube refuses to play (error 153) in a frame that doesn't identify its host page.
  frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
  frame.src = `https://www.youtube-nocookie.com/embed/${youtubeId}?${parameters}`;
  return frame;
}

/** Plays a video inside `element` and returns a function that tears everything down. */
export function startVideo(options: VideoOptions): () => void {
  const { element, cues, muted, focus, onCaption, onOver } = options;
  let frame: HTMLIFrameElement | undefined;
  let player: Player | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let ready = false;
  let readyAt = 0;
  let captionsHandled = false;
  let stopped = false;
  let outOfView = false;
  let pausedByScroll = false;
  let caption = "";

  function updateCaption() {
    const text = findCue(cues, player!.getCurrentTime())?.text ?? "";
    if (text === caption) return;
    caption = text;
    onCaption(text);
  }

  function pauseForScroll() {
    pausedByScroll = true;
    player!.pauseVideo();
  }

  function pauseForAnotherVideo() {
    pausedByScroll = false;
    player!.pauseVideo();
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    if (pauseLastPlayed === pauseForAnotherVideo) pauseLastPlayed = undefined;
    clearInterval(timer);
    observer.disconnect();
    player?.destroy();
    element.replaceChildren();
  }

  function finish() {
    if (stopped) return;
    const hadFocus = frame !== undefined && document.activeElement === frame;
    stop();
    onOver(hadFocus);
  }

  // After a click the frame stays, so the visitor can tap again or read YouTube's error there.
  function handleFailedStart() {
    if (muted) finish();
  }

  function handleReady() {
    if (stopped) return;
    ready = true;
    readyAt = Date.now();
    // Nothing here has touched the player yet, so a pause is the visitor's own.
    if (player!.getPlayerState() !== PAUSED) {
      // Desktop Safari can ignore the autoplay parameter on a frame created by a click.
      if (outOfView) pauseForScroll();
      else player!.playVideo();
    }
    // The frame may have been playing since before the script arrived.
    handleState(player!.getPlayerState());
  }

  function handleState(state: number) {
    if (stopped || !ready) return;
    clearInterval(timer);
    if (state === ENDED) {
      finish();
      return;
    }
    if (state === PLAYING) {
      if (outOfView) {
        pauseForScroll();
        return;
      }
      pausedByScroll = false;
      if (pauseLastPlayed !== pauseForAnotherVideo) pauseLastPlayed?.();
      pauseLastPlayed = pauseForAnotherVideo;
    }
    // YouTube reports no state change for a seek while paused, so the time is read then too.
    if (state === PLAYING || state === PAUSED) {
      updateCaption();
      timer = setInterval(updateCaption, CAPTION_INTERVAL_MS);
    }
  }

  // YouTube shows its own captions over a muted video, repeating the line below the player. Its
  // captions module announces itself just after the player is ready. A later announcement means the
  // visitor turned captions on, so it is left alone.
  function turnOffYouTubeCaptions() {
    if (stopped || !ready || captionsHandled || !player!.getOptions().includes("captions")) return;
    captionsHandled = true;
    if (Date.now() - readyAt <= CAPTIONS_OFF_WINDOW_MS) player!.setOption("captions", "track", {});
  }

  async function attachPlayer(target: HTMLIFrameElement) {
    let api: YouTubeApi;
    try {
      api = await loadApi();
    } catch {
      return; // The frame plays without the script, just with no captions or scroll pausing.
    }
    if (stopped) return;
    player = new api.Player(target, {
      events: {
        onReady: handleReady,
        onStateChange: (event) => handleState(event.data),
        onApiChange: turnOffYouTubeCaptions,
        onAutoplayBlocked: handleFailedStart,
        onError: handleFailedStart,
      },
    });
  }

  function start() {
    frame = createFrame(options);
    element.replaceChildren(frame);
    if (focus) frame.focus();
    // Watch the frame and not its container, because only the frame grows in fullscreen.
    observer.disconnect();
    observer.observe(frame);
    void attachPlayer(frame);
  }

  function handleVisibility(entry: IntersectionObserverEntry) {
    const mostlyVisible = entry.isIntersecting && entry.intersectionRatio >= VISIBLE_RATIO;
    if (!frame) {
      if (mostlyVisible) start();
      return;
    }
    outOfView = !entry.isIntersecting;
    if (!player || !ready) return;
    if (outOfView && [PLAYING, BUFFERING].includes(player.getPlayerState())) {
      pauseForScroll();
    } else if (mostlyVisible && pausedByScroll) {
      pausedByScroll = false;
      player.playVideo();
    }
  }

  const observer = new IntersectionObserver((entries) => handleVisibility(entries.at(-1)!), {
    threshold: [0, VISIBLE_RATIO],
  });
  if (muted) observer.observe(element);
  else start();
  return stop;
}
