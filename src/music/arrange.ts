/**
 * Arranging: the page brings a list of places it wants to pass, the song brings
 * its accents. This decides which place is reached on which accent, and how the
 * page moves in between, so that things land with the music and not just near it.
 *
 * It runs in the visitor's browser because only there is it known how tall
 * everything is; it also means new projects or another song need no new timing.
 */
import { after, type Song } from "./score";

export interface Stop {
  /** Scroll position. */
  y: number;
  /** Seconds it would like since the last stop. All of them are scaled to fit. */
  takes: number;
  /** How well it would suit the moment the song breaks loose, 0…1. */
  entrance?: number;
}

export interface Arrangement {
  /** When each stop is reached. */
  times: number[];
  scrollAt: (time: number) => number;
}

/** Resolution of the tables below, per second. */
const RATE = 60;
/** How long the page keeps the momentum of an accent, in seconds. */
const MOMENTUM = 0.13;
/** How much faster the page goes once the song has broken loose: 2 ** 0.25, a fifth. */
const LOOSE = 0.25;

export function arrange(stops: Stop[], song: Song): Arrangement {
  const times = land(stops, song);
  const flow = momentum(song);
  // Between stops the page doesn't move at a constant speed but as hard as the
  // song plays: x is how much music has passed, y where the page is.
  const x = times.map(flow);
  const y = stops.map((stop) => stop.y);
  const slope = tangents(x, y);
  return {
    times,
    scrollAt: (time) => {
      const i = Math.min(Math.max(after(times, time) - 1, 0), times.length - 2);
      if (i < 0) return y[0] ?? 0;
      const width = x[i + 1] - x[i] || 1;
      const t = Math.min(1, Math.max(0, (flow(time) - x[i]) / width));
      const t2 = t * t;
      const t3 = t2 * t;
      return (
        (2 * t3 - 3 * t2 + 1) * y[i] +
        (t3 - 2 * t2 + t) * width * slope[i] +
        (3 * t2 - 2 * t3) * y[i + 1] +
        (t3 - t2) * width * slope[i + 1]
      );
    },
  };
}

/** Give every stop a time, on a strong accent close to where it would like to be. */
function land(stops: Stop[], song: Song) {
  const { drop, finale } = song;
  const entrance = drop === null ? -1 : entranceAt(stops, drop, finale);
  if (drop === null || entrance < 0) return [0, ...between(stops, 0, finale, song)];
  return [
    0,
    ...between(stops.slice(0, entrance + 1), 0, drop, song),
    ...between(stops.slice(entrance), drop, finale, song),
  ];
}

/**
 * The stop that is reached the moment the song breaks loose: preferably a big one,
 * and one that is due about then anyway. None if half the page would have to rush.
 */
function entranceAt(stops: Stop[], drop: number, finale: number) {
  const total = stops.reduce((sum, { takes }) => sum + takes, 0);
  let [best, most, wanted] = [-1, 0, 0];
  stops.forEach(({ takes, entrance = 0 }, i) => {
    wanted += takes;
    // 0 = just right, 1 = one half goes twice as fast as it should.
    const strain = Math.abs(Math.log2(((drop / wanted) * (total - wanted)) / (finale - drop)) - LOOSE);
    if (!entrance || strain > 1.2) return;
    const score = 1 + entrance - strain;
    if (score > most) [best, most] = [i, score];
  });
  return best;
}

/** The stops strictly after the first, given that the last is reached at `end`. */
function between(stops: Stop[], start: number, end: number, song: Song) {
  const wanted = stops.slice(1).map((stop) => stop.takes);
  const scale = (end - start) / wanted.reduce((sum, takes) => sum + takes, 0);
  let at = start;
  const ideal = wanted.map((takes) => (at += takes * scale));

  // Every stop considers the accents around its ideal time; the best sequence
  // over all of them wins (Viterbi). Arriving off the beat is allowed, but it
  // scores nothing.
  interface Choice {
    time: number;
    score: number;
    back: Choice | null;
  }
  let choices: Choice[] = [{ time: start, score: 0, back: null }];
  ideal.forEach((target, i) => {
    const room = wanted[i] * scale;
    const ahead = (wanted[i + 1] ?? wanted[i]) * scale;
    const reach = Math.min(4, Math.max(0.35, 0.6 * Math.min(room, ahead)));
    const options =
      i === ideal.length - 1
        ? [{ time: end, worth: 0 }]
        : [
            { time: target, worth: 0 },
            ...song.accents
              .filter(({ time }) => Math.abs(time - target) < reach && time > start && time < end)
              .map(({ time, power }) => ({
                time,
                worth: 0.35 + power - 0.6 * ((time - target) / reach) ** 2,
              })),
          ];
    const next: Choice[] = [];
    for (const { time, worth } of options) {
      let best: Choice | null = null;
      for (const choice of choices) {
        const gap = time - choice.time;
        if (gap < room * 0.35) continue;
        // Even spacing matters too, or neighbours would bunch up on one side.
        const score = choice.score + worth - 0.5 * (gap / room - 1) ** 2;
        if (!best || score > best.score) best = { time, score, back: choice };
      }
      if (best) next.push(best);
    }
    // Nothing fits when the accents are far from even: fall back to the ideal.
    if (!next.length) {
      const back = choices.reduce((a, b) => (b.score > a.score ? b : a));
      next.push({ time: Math.max(target, back.time + room * 0.35), score: back.score, back });
    }
    choices = next;
  });

  const out: number[] = [];
  let step: Choice | null = choices.reduce((a, b) => (b.score > a.score ? b : a));
  while (step?.back) {
    out.unshift(step.time);
    step = step.back;
  }
  out[out.length - 1] = end;
  return out;
}

/** How much music has passed at a given time: loud seconds count for more. */
function momentum(song: Song) {
  const size = Math.ceil(song.duration * RATE) + 2;
  const push = new Float32Array(size);
  for (const { time, power } of song.accents) {
    const first = Math.max(0, Math.ceil(time * RATE));
    for (let i = first; i < Math.min(size, first + MOMENTUM * 7 * RATE); i++) {
      const age = (i / RATE - time) / MOMENTUM;
      push[i] += 2.1 * power * age * Math.exp(1 - age);
    }
  }
  const sum = new Float64Array(size);
  for (let i = 1; i < size; i++) {
    sum[i] = sum[i - 1] + (0.4 + 0.8 * song.energyAt(i / RATE) + Math.min(3, push[i])) / RATE;
  }
  return (time: number) => {
    const at = Math.min(size - 1.001, Math.max(0, time * RATE));
    const i = Math.floor(at);
    return sum[i] + (sum[i + 1] - sum[i]) * (at - i);
  };
}

/**
 * Speeds at the stops for a curve that never overshoots or turns back
 * (Fritsch-Carlson): it slows into a rest and picks up again on the way out.
 */
function tangents(x: number[], y: number[]) {
  const n = x.length;
  const slope = (i: number) => (y[i + 1] - y[i]) / (x[i + 1] - x[i] || 1);
  return x.map((_, i) => {
    if (i === 0 || i === n - 1) return 0;
    const [a, b] = [slope(i - 1), slope(i)];
    if (a <= 0 || b <= 0) return 0;
    const [before, behind] = [x[i] - x[i - 1], x[i + 1] - x[i]];
    const [w1, w2] = [2 * behind + before, behind + 2 * before];
    return (w1 + w2) / (w1 / a + w2 / b);
  });
}
