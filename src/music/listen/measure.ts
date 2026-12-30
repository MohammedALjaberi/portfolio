/**
 * The ear: turns sound into a few numbers every 10 ms. How loud it is, and how
 * sharply the low, middle and high registers are getting louder.
 */
export const RATE = 48000;
/** Seconds between two measurements. */
export const STEP = 0.01;

/** One value every STEP seconds, from the first to the last. */
export interface Measurements {
  db: Float32Array;
  registers: Float32Array[];
}

/** Samples it takes in at a time, and how many of the latest ones count as now. */
const SIZE = 2048;
const NOW = 960;
/** An attack is at its sharpest this long after it began. */
const LATE = 0.018;
/** Quarter octaves from 40 Hz to 11 kHz. */
const EDGES: number[] = [];
for (let f = 40; f < 11000; f *= 2 ** 0.25) EDGES.push(f);
const registerOf = (f: number) => (f < 160 ? 0 : f < 2000 ? 1 : 2);

/** `samples` at RATE. */
export function measure(samples: Float32Array): Measurements {
  const size = Math.ceil(samples.length / RATE / STEP);
  const db = new Float32Array(size);
  const registers = [0, 1, 2].map(() => new Float32Array(size));
  const fade = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  const re = new Float32Array(SIZE);
  const im = new Float32Array(SIZE);
  let previous: number[] | null = null;

  for (let step = 0; step < size; step++) {
    const start = Math.round((step * STEP + LATE) * RATE) - SIZE;
    let power = 0;
    re.fill(0);
    im.fill(0);
    for (let i = Math.max(0, -start); i < Math.min(SIZE, samples.length - start); i++) {
      const sample = samples[start + i];
      if (i >= SIZE - NOW) power += sample * sample;
      re[i] = sample * fade[i];
    }
    db[step] = 10 * Math.log10(power / NOW + 1e-10);
    transform(re, im);

    const bands: number[] = [];
    for (let b = 0; b < EDGES.length - 1; b++) {
      const from = Math.max(1, Math.floor((EDGES[b] * SIZE) / RATE));
      const to = Math.max(from + 1, Math.ceil((EDGES[b + 1] * SIZE) / RATE));
      let energy = 0;
      for (let k = from; k < to; k++) energy += re[k] * re[k] + im[k] * im[k];
      bands.push(Math.log1p((1000 * Math.sqrt(energy / (to - from))) / SIZE));
    }
    const count = [0, 0, 0];
    bands.forEach((level, b) => {
      const register = registerOf(EDGES[b]);
      count[register]++;
      if (previous) registers[register][step] += Math.max(0, level - previous[b]);
    });
    registers.forEach((register, r) => (register[step] /= count[r]));
    previous = bands;
  }
  return { db, registers };
}

/** In-place FFT. */
function transform(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const step = (-2 * Math.PI) / size;
    const [wr, wi] = [Math.cos(step), Math.sin(step)];
    for (let i = 0; i < n; i += size) {
      let [cr, ci] = [1, 0];
      for (let k = i; k < i + size / 2; k++) {
        const o = k + size / 2;
        const tr = re[o] * cr - im[o] * ci;
        const ti = re[o] * ci + im[o] * cr;
        re[o] = re[k] - tr;
        im[o] = im[k] - ti;
        re[k] += tr;
        im[k] += ti;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
}
