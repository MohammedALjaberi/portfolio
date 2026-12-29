/**
 * Hearing: turn a few measurements per moment into what the page needs to know
 * about a song. Loudness, accents, beats, and the point where it breaks loose.
 * Only used while developing (see listen.ts); visitors get the result.
 */
import { after, ENERGY_RATE, type Score } from "../score";

/**
 * One measurement: [second, loudness in dB, how sharply the low, middle and high
 * registers got louder]. They come every STEP seconds.
 */
export type Frame = [number, number, number, number, number];

export const STEP = 0.01;
const PER_SECOND = 1 / STEP;

type Heard = Pick<Score, "heard" | "energy" | "hits" | "beats" | "drop">;

/** `range` fixes what counts as silent and as loud, when only a part was heard. */
export function hear(frames: Frame[], duration: number, range?: [number, number]): Heard {
  const size = Math.ceil(duration * PER_SECOND);
  const db = new Float32Array(size);
  const registers = [0, 1, 2].map(() => new Float32Array(size));
  const known = new Uint8Array(size);
  for (const [time, level, ...sharpness] of frames) {
    const i = Math.round(time * PER_SECOND);
    if (i < 0 || i >= size) continue;
    db[i] = level;
    registers.forEach((register, r) => (register[i] = sharpness[r]));
    known[i] = 1;
  }
  mend(db, registers, known);

  const end = known.lastIndexOf(1) + 1;
  const loudness = energyOf(db, known, range);
  const onset = onsets(registers);
  const beats = beatsOf(onset, end);
  const hits = accents(onset, registers, loudness, beats, known);
  return {
    heard: round(known.reduce((sum, v) => sum + v, 0) * STEP, 1),
    energy: Array.from({ length: Math.ceil(end * STEP * ENERGY_RATE) }, (_, i) => {
      const at = Math.min(end - 1, Math.round((i / ENERGY_RATE) * PER_SECOND));
      return known[at] ? round(loudness[at], 2) : -1;
    }),
    hits,
    beats,
    drop: dropOf(hits, loudness, duration, known),
  };
}

/**
 * Close the holes: seconds that were skipped, or never arrived. They are not
 * silence, and taking them for it would make a grand entrance of whatever comes
 * next. A few lost frames are bridged; longer holes stay marked as unknown, and
 * get the loudness of their surroundings so that nothing stands out at the edges.
 */
function mend(db: Float32Array, registers: Float32Array[], known: Uint8Array) {
  const size = db.length;
  const level = (from: number, to: number) => {
    const near = [...db.subarray(Math.max(0, from), to)].filter((_, i) => known[Math.max(0, from) + i]);
    return near.length ? near.reduce((sum, v) => sum + v, 0) / near.length : null;
  };
  for (let from = 0; from < size; from++) {
    if (known[from]) continue;
    let to = from;
    while (to < size && !known[to]) to++;
    const isShort = to - from <= 0.3 * PER_SECOND;
    const reach = (isShort ? 0.05 : 0.5) * PER_SECOND;
    const before = level(from - reach, from);
    const behind = level(to, to + reach);
    const middle = (from + to) / 2;
    for (let i = from; i < to; i++) db[i] = (i < middle ? (before ?? behind) : (behind ?? before)) ?? -100;
    if (isShort) known.fill(1, from, to);
    // Jumping into the middle of a note sounds like a hard attack. It isn't one.
    else registers.forEach((register) => register.fill(0, to, to + 0.12 * PER_SECOND));
    from = to;
  }
}

/** 0 = the quiet parts of this song, 1 = its loudest, averaged over ±0.2 s. */
function energyOf(db: Float32Array, known: Uint8Array, range?: [number, number]) {
  const reach = 0.2 * PER_SECOND;
  const power = db.map((level) => 10 ** (level / 10));
  const smooth = movingMean(power, reach).map((mean) => 10 * Math.log10(mean + 1e-10));
  const audible = [...smooth].filter((level, i) => known[i] && level > -60);
  const loud = range?.[1] ?? quantile(audible, 0.9);
  // A song that is loud throughout still shouldn't flicker between 0 and 1.
  const quiet = range?.[0] ?? Math.min(quantile(audible, 0.08), loud - 12);
  return smooth.map((level) => Math.min(1, Math.max(0, (level - quiet) / (loud - quiet))));
}

/** One curve that peaks whenever something is struck, plucked or sung anew. */
function onsets(registers: Float32Array[]) {
  const [low, mid, high] = registers;
  const sum = low.map((_, i) => 0.5 * low[i] + mid[i] + 1.2 * high[i]);
  const smooth = sum.map((v, i) => 0.25 * (sum[i - 1] ?? 0) + 0.5 * v + 0.25 * (sum[i + 1] ?? 0));
  // Against its own surroundings: a busy passage has to try harder.
  const usual = movingMedian(smooth, 0.5 * PER_SECOND);
  return smooth.map((v, i) => Math.max(0, v - usual[i]));
}

function accents(
  onset: Float32Array,
  registers: Float32Array[],
  loudness: Float32Array,
  beats: number[],
  known: Uint8Array,
) {
  const near = Math.round(0.07 * PER_SECOND);
  const peaks: number[] = [];
  for (let i = 1; i < onset.length - 1; i++) {
    if (!onset[i]) continue;
    let highest = true;
    for (let j = Math.max(0, i - near); j <= Math.min(onset.length - 1, i + near); j++) {
      if (onset[j] > onset[i] || (onset[j] === onset[i] && j < i)) highest = false;
    }
    if (highest) peaks.push(i);
  }
  const typical = quantile(peaks.map((i) => onset[i]), 0.95) || 1;
  const scale = registers.map((register) => quantile(peaks.map((i) => register[i]), 0.95) || 1);

  // Real recordings never stop trembling: vibrato, breath, reverb. Only what
  // stands out from that is an accent, and what stands out depends on the
  // company: a voice on its own has accents too, long before the drums arrive.
  const surroundings = (i: number) => {
    const around: number[] = [];
    for (let j = Math.max(0, i - 4 * PER_SECOND); j < Math.min(onset.length, i + 4 * PER_SECOND); j += 3) {
      if (known[j]) around.push(onset[j]);
    }
    const company = peaks.filter((j) => Math.abs(j - i) < 6 * PER_SECOND).map((j) => onset[j]);
    const floor = quantile(around, 0.88);
    return { floor, top: Math.max(quantile(company, 0.96), 0.3 * typical, floor * 1.5) };
  };
  // Music puts its weight on the beat, noise doesn't.
  const metre = (time: number) => {
    const k = after(beats, time);
    if (k === 0 || k === beats.length) return 0.8;
    const phase = (time - beats[k - 1]) / (beats[k] - beats[k - 1]);
    const off = Math.min(phase, 1 - phase) * (beats[k] - beats[k - 1]);
    return off < 0.06 ? 1 : Math.abs(phase - 0.5) < 0.1 ? 0.85 : 0.65;
  };

  const found = peaks
    .map((i) => {
      const { floor, top } = surroundings(i);
      const sharp = Math.min(1.2, (onset[i] - floor) / (top - floor));
      // Loudness just after the attack: a soft note in a storm isn't an accent,
      // and a sharp one in a whisper is only a small one.
      const loud = loudness[Math.min(loudness.length - 1, i + 8)];
      const [low, mid, high] = registers.map((register, r) => register[i] / scale[r]);
      return {
        i,
        power: Math.max(0, sharp) * metre(i * STEP) * (0.35 + 0.65 * loud),
        tone: (0.5 * mid + high) / (low + mid + high || 1),
      };
    })
    .sort((a, b) => b.power - a.power);
  const hardest = quantile(found.map(({ power }) => power), 0.985) || 1;

  // Strongest first; each one masks the smaller ones right next to it.
  const kept: typeof found = [];
  for (const accent of found) {
    if (accent.power < 0.13 * hardest) break;
    const masked = kept.some(({ i, power }) => {
      const gap = Math.abs(i - accent.i);
      return gap < 0.11 * PER_SECOND || (gap < 0.2 * PER_SECOND && power > accent.power * 1.6);
    });
    if (!masked) kept.push(accent);
  }
  return kept
    .sort((a, b) => a.i - b.i)
    .map(({ i, power, tone }): [number, number, number] => [
      round(i * STEP, 2),
      round(Math.min(1, power / hardest), 2),
      round(tone, 2),
    ]);
}

/** Beat tracking by dynamic programming (Ellis, 2007), with a tempo that may drift. */
function beatsOf(onset: Float32Array, size: number) {
  if (size < 6 * PER_SECOND) return [];
  const period = tempo(onset, size);
  const spread = Math.sqrt(onset.reduce((sum, v) => sum + v * v, 0) / size) || 1;
  const total = new Float32Array(size);
  const back = new Int32Array(size).fill(-1);
  for (let i = 0; i < size; i++) {
    const beat = period(i);
    let best = 0;
    for (let j = Math.max(0, Math.round(i - 2 * beat)); j <= i - beat / 2; j++) {
      const score = total[j] - 100 * Math.log((i - j) / beat) ** 2;
      if (score > best) {
        best = score;
        back[i] = j;
      }
    }
    total[i] = best + onset[i] / spread;
  }
  let at = size - 1;
  for (let i = Math.max(0, Math.round(size - period(size - 1))); i < size; i++) {
    if (total[i] > total[at]) at = i;
  }
  const beats: number[] = [];
  for (; at >= 0; at = back[at]) beats.unshift(round(at * STEP, 2));
  return beats;
}

/** How many frames a beat lasts around a given frame. */
function tempo(onset: Float32Array, size: number) {
  const [shortest, longest] = [0.32 * PER_SECOND, 1 * PER_SECOND];
  const hop = 2 * PER_SECOND;
  const half = 6 * PER_SECOND;
  const lags = Array.from({ length: longest - shortest + 1 }, (_, i) => shortest + i);
  const alike = (from: number, to: number, lag: number) => {
    let sum = 0;
    for (let i = from; i < to - lag - 1; i++) {
      sum += onset[i] * Math.max(onset[i + lag], 0.7 * onset[i + lag - 1], 0.7 * onset[i + lag + 1]);
    }
    return sum / Math.max(1, to - lag - from);
  };
  const windows: number[][] = [];
  for (let centre = 0; centre < size + hop; centre += hop) {
    const from = Math.max(0, Math.min(centre - half, size - 2 * half));
    const to = Math.min(size, from + 2 * half);
    const base = alike(from, to, 0) || 1;
    windows.push(
      lags.map((lag) => {
        const comb = alike(from, to, lag) + 0.6 * alike(from, to, 2 * lag) + 0.4 * alike(from, to, 4 * lag);
        // People clap along at about 100 a minute, not at 50 or 200.
        return (comb / base) * Math.exp(-0.5 * (Math.log2(lag / (0.6 * PER_SECOND)) / 0.8) ** 2);
      }),
    );
  }
  // The tempo that explains every window best without jumping about.
  let score = windows[0];
  const from = windows.slice(1).map((window) => {
    const best = lags.map((lag) => {
      let top = 0;
      lags.forEach((other, k) => {
        if (score[k] - 1.5 * Math.abs(Math.log2(lag / other)) > score[top] - 1.5 * Math.abs(Math.log2(lag / lags[top]))) top = k;
      });
      return top;
    });
    score = window.map((v, k) => v + score[best[k]] - 1.5 * Math.abs(Math.log2(lags[k] / lags[best[k]])));
    return best;
  });
  let k = score.indexOf(Math.max(...score));
  const path = [k];
  for (let w = from.length - 1; w >= 0; w--) path.unshift((k = from[w][k]));
  return (i: number) => lags[path[Math.min(path.length - 1, Math.round(i / hop))]];
}

/**
 * The accent after which it gets the most louder, and stays that way. Coming back
 * after a pause isn't enough, so what counts is the next 6 seconds as well as the
 * next 18, against just as many before it.
 */
function dropOf(hits: Score["hits"], loudness: Float32Array, duration: number, known: Uint8Array) {
  /** How much louder it is after a point in time. Null if too little of it was heard. */
  const jump = (time: number, span: number) => {
    const before = level(time - span, time - 0.1);
    const behind = level(time, time + span);
    return before === null || behind === null ? null : behind - before;
  };
  const level = (from: number, to: number) => {
    let [sum, count] = [0, 0];
    for (let i = Math.max(0, Math.round(from * PER_SECOND)); i < Math.min(loudness.length, to * PER_SECOND); i++) {
      if (!known[i]) continue;
      sum += loudness[i];
      count++;
    }
    return count < 2 * PER_SECOND ? null : sum / count;
  };
  const jumps = hits.flatMap(([time, power]) => {
    if (time < duration * 0.2 || time > duration * 0.8 || power < 0.4) return [];
    const [soon, lasting] = [jump(time, 6), jump(time, 18)];
    return soon === null || lasting === null ? [] : [{ time, power, height: soon + lasting + 0.2 * power }];
  });
  const highest = jumps.reduce((best, jump) => (jump.height > best.height ? jump : best), { time: 0, power: 0, height: 0.45 });
  if (!highest.time) return null;
  // The accents right after a drop look just as impressive. It's the first one,
  // but not the short note that leads up to it.
  return jumps.find(
    ({ time, power, height }) =>
      time > highest.time - 2.5 && height > highest.height - 0.2 && power > 0.6 * highest.power,
  )!.time;
}

const round = (v: number, digits: number) => Number(v.toFixed(digits));

function quantile(values: number[], q: number) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
}

function movingMean(values: Float32Array, reach: number) {
  const sum = new Float64Array(values.length + 1);
  values.forEach((v, i) => (sum[i + 1] = sum[i] + v));
  return values.map((_, i) => {
    const a = Math.max(0, i - reach);
    const b = Math.min(values.length, i + reach + 1);
    return (sum[b] - sum[a]) / (b - a);
  });
}

function movingMedian(values: Float32Array, reach: number) {
  // Every fifth neighbour is plenty for a median, and five times as quick.
  return values.map((_, i) => {
    const window: number[] = [];
    for (let j = Math.max(0, i - reach); j <= Math.min(values.length - 1, i + reach); j += 5) window.push(values[j]);
    return quantile(window, 0.5);
  });
}
