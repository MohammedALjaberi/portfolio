/**
 * The ear. Turns sound into five numbers every 10 ms and forgets the sound:
 * when it was, how loud it was, and how sharply the low, middle and high
 * registers got louder. Runs on the audio thread, only while developing.
 */
declare const sampleRate: number;
declare const currentTime: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

const SIZE = 2048;
const HOP = Math.round(sampleRate / 100);
/** Quarter octaves from 40 Hz to 11 kHz. */
const EDGES: number[] = [];
for (let f = 40; f < 11000; f *= 2 ** 0.25) EDGES.push(f);
const registerOf = (f: number) => (f < 160 ? 0 : f < 2000 ? 1 : 2);

class Ear extends AudioWorkletProcessor {
  private ring = new Float32Array(SIZE);
  private at = 0;
  private since = 0;
  private re = new Float32Array(SIZE);
  private im = new Float32Array(SIZE);
  private window = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  private previous: number[] | null = null;
  private frames: number[][] = [];

  process([[left, right]]: Float32Array[][]) {
    if (!left) return true;
    for (let i = 0; i < left.length; i++) {
      this.ring[this.at] = (left[i] + (right ?? left)[i]) / 2;
      this.at = (this.at + 1) % SIZE;
      if (++this.since < HOP) continue;
      this.since = 0;
      this.frames.push(this.measure(currentTime + (i + 1) / sampleRate));
      if (this.frames.length === 2) {
        this.port.postMessage(this.frames);
        this.frames = [];
      }
    }
    return true;
  }

  private measure(time: number) {
    const { ring, re, im } = this;
    const recent = HOP * 2;
    let power = 0;
    for (let i = 0; i < SIZE; i++) {
      const sample = ring[(this.at + i) % SIZE];
      if (i >= SIZE - recent) power += sample * sample;
      re[i] = sample * this.window[i];
      im[i] = 0;
    }
    transform(re, im);

    const bands: number[] = [];
    for (let b = 0; b < EDGES.length - 1; b++) {
      const from = Math.max(1, Math.floor((EDGES[b] * SIZE) / sampleRate));
      const to = Math.max(from + 1, Math.ceil((EDGES[b + 1] * SIZE) / sampleRate));
      let energy = 0;
      for (let k = from; k < to; k++) energy += re[k] * re[k] + im[k] * im[k];
      bands.push(Math.log1p((1000 * Math.sqrt(energy / (to - from))) / SIZE));
    }
    const louder = [0, 0, 0];
    const count = [0, 0, 0];
    bands.forEach((level, b) => {
      const register = registerOf(EDGES[b]);
      count[register]++;
      if (this.previous) louder[register] += Math.max(0, level - this.previous[b]);
    });
    this.previous = bands;
    return [time, 10 * Math.log10(power / recent + 1e-10), ...louder.map((sum, r) => sum / count[r])];
  }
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

registerProcessor("ear", Ear);
