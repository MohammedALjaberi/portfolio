/**
 * The song, in numbers. score.json holds no sound, only what the page needs to
 * know: how loud it is, when the accents fall and where it breaks loose.
 */
import type { Hit } from "../motion/pulse";

export interface Score {
  /** Bytes in the file it was learned from: another size is another song. */
  size: number;
  /** Seconds. */
  duration: number;
  /** The second it breaks loose, if it does. */
  drop: number | null;
  /** Loudness, 0…1, ENERGY_RATE times a second. */
  energy: number[];
  beats: number[];
  /** Every accent: [second, power 0…1, register 0 low … 1 high]. */
  hits: [number, number, number][];
}

export interface Accent extends Hit {
  time: number;
}

export interface Song extends Score {
  accents: Accent[];
  /** The last accent that matters. */
  finale: number;
  energyAt: (time: number) => number;
  /** Beats since the start, with a fraction. */
  beatAt: (time: number) => number;
}

export const ENERGY_RATE = 4;

/** Index of the first value that is later than `time`. */
export function after(sorted: ArrayLike<number>, time: number) {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= time) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function readScore(score: Score): Song {
  const { duration, energy, beats } = score;
  const accents: Accent[] = score.hits.map(([time, power, tone]) => ({ time, power, tone }));

  const strongest = Math.max(0, ...accents.map(({ power }) => power));
  const finale =
    accents.filter(({ time, power }) => time > duration * 0.8 && power > strongest * 0.6).pop() ??
    mark(accents, duration - 5);
  finale.moment = "finale";
  finale.power = Math.max(finale.power, 0.9);
  if (score.drop !== null) {
    const drop = mark(accents, score.drop);
    drop.moment = "drop";
    drop.power = 1;
  }

  return {
    ...score,
    accents,
    finale: finale.time,
    energyAt: (time) => {
      const i = Math.floor(time * ENERGY_RATE);
      const [a, b] = [energy[i] ?? 0, energy[i + 1] ?? 0];
      return a + (b - a) * (time * ENERGY_RATE - i);
    },
    beatAt: (time) => {
      const i = after(beats, time);
      if (i === 0 || i === beats.length) return i;
      return i + (time - beats[i - 1]) / (beats[i] - beats[i - 1]);
    },
  };
}

/** The accent at a given second; adds one if there is none. */
function mark(accents: Accent[], time: number) {
  const near = accents.find((accent) => Math.abs(accent.time - time) < 0.12);
  if (near) return near;
  const accent: Accent = { time, power: 0.8, tone: 0.2 };
  accents.splice(after(accents.map((a) => a.time), time), 0, accent);
  return accent;
}
