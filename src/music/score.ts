/**
 * The song, in numbers. score.json holds no sound, only what the page needs to
 * know: how loud it is, when the accents fall and where it breaks loose.
 */
import type { Hit } from "../motion/pulse";

export interface Score {
  /** YouTube video id. */
  video: string;
  title: string;
  artist: string;
  /** Seconds. */
  duration: number;
  /** How much of it has been listened to so far, in seconds. */
  heard: number;
  /** Loudness, 0…1, ENERGY_RATE times a second. -1 where nobody has listened. */
  energy: number[];
  /** Every accent: [second, power 0…1, register 0 low … 1 high]. */
  hits: [number, number, number][];
  beats: number[];
  /** The second it breaks loose, if it does. */
  drop: number | null;
}

export interface Accent extends Hit {
  time: number;
}

export interface Song extends Score {
  accents: Accent[];
  /** The last accent that matters. */
  finale: number;
  /** Whether somebody has listened to this part. */
  knows: (time: number) => boolean;
  energyAt: (time: number) => number;
  /** Beats since the start, with a fraction. */
  beatAt: (time: number) => number;
}

export const ENERGY_RATE = 4;

/** Guessed accents stay below what shakes the page. */
const GUESS = { hardest: 0.55, tone: 0.3 };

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

/** `guess` fills in what hasn't been listened to yet, as well as it can. */
export function readScore(score: Score, guess = true): Song {
  const { duration } = score;
  const knows = (time: number) => (score.energy[Math.floor(time * ENERGY_RATE)] ?? -1) >= 0;
  const beats = keepTime(score);
  const accents: Accent[] = score.hits.map(([time, power, tone]) => ({ time, power, tone }));

  if (guess) accents.push(...countAlong(beats, accents, knows, duration));
  accents.sort((a, b) => a.time - b.time);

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

  const loudness = fillIn(score.energy, Math.ceil(duration * ENERGY_RATE) + 2);

  return {
    ...score,
    beats,
    accents,
    finale: finale.time,
    knows,
    energyAt: (time) => {
      if (time < 0 || time > duration) return 0;
      const i = Math.floor(time * ENERGY_RATE);
      return loudness[i] + (loudness[i + 1] - loudness[i]) * (time * ENERGY_RATE - i);
    },
    beatAt: (time) => {
      const i = after(beats, time);
      if (i === 0 || i === beats.length) return i;
      return i + (time - beats[i - 1]) / (beats[i] - beats[i - 1]);
    },
  };
}

/** Loudness from start to finish, leading from one side of a gap to the other. */
function fillIn(energy: number[], size: number) {
  const out = Array.from({ length: size }, (_, i) => energy[i] ?? -1);
  const usual = (from: number, to: number) => {
    const near = out.slice(Math.max(0, from), to).filter((v) => v >= 0);
    return near.length ? near.reduce((sum, v) => sum + v, 0) / near.length : null;
  };
  for (let from = 0; from < size; from++) {
    if (out[from] >= 0) continue;
    let to = from;
    while (to < size && out[to] < 0) to++;
    const before = usual(from - 6, from);
    // An ending nobody has heard: a little up from a whisper.
    const end = usual(to, to + 6) ?? Math.max(0.5, before ?? 0);
    const start = to === size ? end : (before ?? end);
    for (let i = from; i < to; i++) out[i] = start + ((end - start) * (i - from)) / (to - from);
    from = to;
  }
  return out;
}

/**
 * Accents for the parts nobody has listened to: on the beat, and as hard as that
 * beat of the bar is usually struck in the bars around them.
 */
function countAlong(beats: number[], accents: Accent[], knows: Song["knows"], duration: number) {
  const struck = beats.map((time) => {
    if (!knows(time)) return null;
    return accents.reduce((most, a) => (Math.abs(a.time - time) < 0.08 ? Math.max(most, a.power) : most), 0);
  });
  return beats.flatMap((time, i): Accent[] => {
    if (struck[i] !== null || time > duration - 3) return [];
    const same: number[] = [];
    for (let bars = 1; same.length < 4 && bars * 4 < beats.length; bars++) {
      for (const power of [struck[i - 4 * bars], struck[i + 4 * bars]]) if (typeof power === "number") same.push(power);
    }
    const power = Math.min(GUESS.hardest, same.reduce((sum, v) => sum + v, 0) / same.length);
    return power > 0.15 ? [{ time, power, tone: GUESS.tone }] : [];
  });
}

/** The accent at a given second; adds one if there is none. */
function mark(accents: Accent[], time: number) {
  const near = accents.find((accent) => Math.abs(accent.time - time) < 0.12);
  if (near) return near;
  const accent: Accent = { time, power: 0.8, tone: 0.2 };
  accents.splice(after(accents.map((a) => a.time), time), 0, accent);
  return accent;
}

/** The beats that were heard, carried on at the same tempo to the end. */
function keepTime({ beats, duration }: Score) {
  const out = [...beats];
  const recent = beats.slice(-33);
  if (recent.length < 8) return out;
  const beat = (recent[recent.length - 1] - recent[0]) / (recent.length - 1);
  for (let t = out[out.length - 1] + beat; t < duration; t += beat) out.push(t);
  return out;
}
