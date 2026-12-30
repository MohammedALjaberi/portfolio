/**
 * YouTube's own player, loaded the first time somebody asks for music. Nothing
 * is requested from YouTube before that, and it doesn't set cookies until the
 * video plays (youtube-nocookie.com).
 *
 * Their terms shape the design: the player stays visible, at least 200 px
 * square, with nothing on top of it, and stops when nobody is looking.
 * https://developers.google.com/youtube/terms/required-minimum-functionality
 */
interface YouTubePlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  unMute: () => void;
  setVolume: (percent: number) => void;
  destroy: () => void;
}

interface YouTubeApi {
  Player: new (
    host: HTMLElement,
    options: {
      host: string;
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, number>;
      events: {
        onReady: () => void;
        onStateChange: (event: { data: number }) => void;
        onError: (event: { data: number }) => void;
      };
    },
  ) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export type PlayerState = "ready" | "playing" | "paused" | "buffering" | "over" | "failed";

export interface Player {
  play: () => void;
  pause: () => void;
  seek: (time: number) => void;
  /** Seconds into the video. */
  time: () => number;
  duration: () => number;
  /** Full volume, for listening. */
  loud: () => void;
  destroy: () => void;
}

const STATES: Record<number, PlayerState> = { 0: "over", 1: "playing", 2: "paused", 3: "buffering" };

let api: Promise<YouTubeApi> | undefined;

function loadApi() {
  api ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      // Offline or blocked. Forget about it, so that trying again can work.
      script.remove();
      api = undefined;
      reject(new Error("The YouTube player could not be loaded"));
    };
    document.head.append(script);
  });
  return api;
}

/** Put a player into an element. Returns at once; `on` says how it is doing. */
export function createPlayer(stage: HTMLElement, video: string, on: (state: PlayerState) => void): Player {
  // YouTube replaces the element it is given with its own frame.
  const host = document.createElement("div");
  stage.replaceChildren(host);
  let player: YouTubePlayer | undefined;
  let ready = false;
  let gone = false;

  loadApi()
    .then(({ Player }) => {
      if (gone) return;
      player = new Player(host, {
        host: "https://www.youtube-nocookie.com",
        videoId: video,
        width: "100%",
        height: "100%",
        playerVars: { playsinline: 1, rel: 0 },
        events: {
          onReady: () => {
            ready = true;
            on("ready");
          },
          onStateChange: ({ data }) => STATES[data] && on(STATES[data]),
          onError: () => on("failed"),
        },
      });
    })
    .catch(() => !gone && on("failed"));

  const whenReady = (act: (player: YouTubePlayer) => void) => () => {
    if (ready && player) act(player);
  };
  return {
    play: whenReady((p) => p.playVideo()),
    pause: whenReady((p) => p.pauseVideo()),
    seek: (time) => ready && player?.seekTo(time, true),
    time: () => (ready && player?.getCurrentTime()) || 0,
    duration: () => (ready && player?.getDuration()) || 0,
    loud: whenReady((p) => {
      p.unMute();
      p.setVolume(100);
    }),
    destroy: () => {
      gone = true;
      player?.destroy();
      stage.replaceChildren();
    },
  };
}
