/**
 * Listening to a song once, so that the page can perform it ever after. Only
 * while developing, and only with permission: the browser asks to share this
 * tab, and that is all it can hear. What is kept are measurements (see
 * ear.worklet.ts and hear.ts); the sound itself is never stored.
 */
import type { Hit } from "../../motion/pulse";
import type { Score } from "../score";
import type { Player } from "../youtube";
import { hear, type Frame } from "./hear";
import { tie, type Reading } from "./tie";

/** Hearing lag to assume if the baton can't be made out, in seconds. */
const USUAL_LAG = 0.044;

export interface Ears {
  /** Everything heard so far, on the audio clock. */
  frames: Frame[];
  now: () => number;
  onFrames: (react: ((frames: Frame[]) => void) | null) => void;
  close: () => void;
}

/** Ask for this tab's sound. Has to be called from a click. */
export async function openEars(): Promise<Ears> {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    // Chrome's additions; elsewhere they are ignored.
    ...{ preferCurrentTab: true, selfBrowserSurface: "include", systemAudio: "exclude" },
  });
  const quit = (problem: string) => {
    stream.getTracks().forEach((track) => track.stop());
    return new Error(problem);
  };
  const [picture] = stream.getVideoTracks();
  if (picture?.getSettings().displaySurface !== "browser") {
    throw quit("That wasn't this tab. Please choose “This Tab” in the dialog.");
  }
  picture.enabled = false;
  if (!stream.getAudioTracks().length) {
    throw quit("The tab was shared without its sound. Please leave “Also share tab audio” switched on.");
  }

  const context = new AudioContext({ sampleRate: 48000 });
  await context.audioWorklet.addModule(new URL("./ear.worklet.ts", import.meta.url));
  const ear = new AudioWorkletNode(context, "ear");
  const frames: Frame[] = [];
  let react: ((frames: Frame[]) => void) | null = null;
  ear.port.onmessage = ({ data }: MessageEvent<Frame[]>) => {
    frames.push(...data);
    react?.(data);
  };
  // A node is only run if it leads somewhere; this one leads to silence.
  context
    .createMediaStreamSource(stream)
    .connect(ear)
    .connect(new GainNode(context, { gain: 0 }))
    .connect(context.destination);
  await context.resume();
  return {
    frames,
    now: () => context.currentTime,
    onFrames: (listener) => (react = listener),
    close: () => {
      react = null;
      stream.getTracks().forEach((track) => track.stop());
      void context.close();
    },
  };
}

/** Reads the audio clock and the clock of whatever is playing side by side. */
function syncTo(ears: Ears, playing: () => number | null) {
  const readings: Reading[] = [];
  // Not once a frame: a window that is covered by another one doesn't draw any.
  const watch = setInterval(() => {
    const time = playing();
    // A clock that stands still is waiting for the network.
    if (time !== null && time !== readings[readings.length - 1]?.[1]) readings.push([ears.now(), time]);
  }, 16);
  return {
    stop: () => clearInterval(watch),
    /** Turns audio times into player times, once everything has been heard. */
    tie: () => tie(readings),
  };
}

const TAPS = [0.3, 0.75, 1.2];

/**
 * Three taps of a baton before the music starts, to measure how long sound takes
 * to get from a player to the ear. Everything heard is shifted back by that.
 */
export async function tapBaton(ears: Ears) {
  const audio = new Audio(URL.createObjectURL(taps()));
  const clock = syncTo(ears, () => (audio.paused ? null : audio.currentTime));
  await audio.play();
  await new Promise((done) => (audio.onended = done));
  await new Promise((done) => setTimeout(done, 150));
  clock.stop();
  URL.revokeObjectURL(audio.src);

  const timeOf = clock.tie();
  const heard = ears.frames.flatMap(([time, level, ...sharpness]) => {
    const at = timeOf(time);
    return at === null ? [] : [{ at, level, sharp: sharpness.reduce((a, b) => a + b, 0) }];
  });
  if (!heard.some(({ level }) => level > -65)) {
    throw new Error("Nothing can be heard from this tab. Is it muted, or was its sound not shared?");
  }
  const lags = TAPS.map((tap) => {
    const near = heard.filter(({ at }) => at > tap - 0.05 && at < tap + 0.25);
    return near.reduce((best, frame) => (frame.sharp > best.sharp ? frame : best), { at: Infinity, sharp: 0 }).at - tap;
  }).sort((a, b) => a - b);
  return lags[1] > 0 && lags[2] - lags[0] < 0.04 ? lags[1] : USUAL_LAG;
}

/** A second and a half of wood on wood, as a WAV file. */
function taps() {
  // The rate YouTube plays at: resampling would add a delay of its own.
  const rate = 48000;
  const length = 1.5 * rate;
  const view = new DataView(new ArrayBuffer(44 + length * 2));
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, length * 2, true);
  for (const tap of TAPS) {
    for (let i = 0; i < 0.08 * rate; i++) {
      const t = i / rate;
      const wood = Math.sin(2 * Math.PI * 880 * t) + 0.6 * Math.sin(2 * Math.PI * 2340 * t);
      view.setInt16(44 + 2 * (Math.round(tap * rate) + i), 9000 * wood * Math.exp(-t / 0.012), true);
    }
  }
  return new Blob([view], { type: "audio/wav" });
}

interface Lesson {
  ears: Ears;
  player: Player;
  score: Score;
  lag: number;
  isPlaying: () => boolean;
}

/** Listen to the whole song. `finish` turns what was heard into a score. */
export function follow({ ears, player, score, lag, isPlaying }: Lesson) {
  const clock = syncTo(ears, () => (isPlaying() ? player.time() : null));
  return {
    stop: clock.stop,
    finish(): Score {
      clock.stop();
      const timeOf = clock.tie();
      const frames = ears.frames.flatMap(([time, ...rest]): Frame[] => {
        const at = timeOf(time);
        return at === null ? [] : [[at - lag, ...rest]];
      });
      const duration = Math.round(player.duration());
      return { ...score, duration, ...hear(frames, duration) };
    },
  };
}

/**
 * Accents as they happen, for the parts of the song that aren't known yet. A
 * tenth of a second late, and it can't know what is coming, but it is live.
 */
export function live(ears: Ears, on: { loudness: (energy: number) => void; accent: (hit: Hit) => void }) {
  const recent: number[] = [];
  let [last, rising] = [0, 0];
  let loudest = -20;
  ears.onFrames((frames) => {
    for (const [time, level, low, mid, high] of frames) {
      loudest = Math.max(level, loudest - 0.01, -35);
      const loudness = Math.min(1, Math.max(0, (level - loudest + 22) / 20));
      on.loudness(loudness);
      const onset = 0.5 * low + mid + 1.2 * high;
      recent.push(onset);
      if (recent.length > 500) recent.shift();
      const sorted = [...recent].sort((a, b) => a - b);
      const floor = sorted[Math.floor(sorted.length * 0.88)];
      const top = Math.max(sorted[Math.floor(sorted.length * 0.99)], floor * 1.5);
      const sharp = (rising - floor) / (top - floor || 1);
      // The moment it stops rising, it has peaked.
      if (onset < rising && sharp > 0.4 && time - last > 0.13) {
        last = time;
        on.accent({
          power: Math.min(1, sharp) * (0.35 + 0.65 * loudness),
          tone: (0.5 * mid + high) / (low + mid + high || 1),
        });
      }
      rising = onset;
    }
  });
}

/** Hand the score to the dev server, which writes src/music/score.json. */
export async function save(score: Score) {
  const response = await fetch("/__score", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(score),
  });
  if (!response.ok) throw new Error(`The score could not be saved: ${await response.text()}`);
}
