/**
 * Pen: describe a stroke the way you would steer a hand. "Go there, arrive
 * facing this way." Curves leave with the heading they arrived with, so every
 * join is smooth unless you ask for a corner with `turn()`.
 *
 * Headings are degrees: 0 → right, 90 → down, -90 → up.
 */
export interface Stroke {
  /** Flat polyline: x0, y0, x1, y1, … */
  xy: number[];
  /** Distance travelled (px) at each point. */
  at: number[];
  /** Which layer each point was drawn on (see `Pen.on`). */
  layer: string[];
  /** Pressure at each point, 1 = the full width of the nib. */
  weight: number[];
  /** Named distances, for syncing other motion to the line. */
  marks: Record<string, number>;
  length: number;
}

interface Frame {
  x: number;
  y: number;
  scale: number;
}

const RAD = Math.PI / 180;

export class Pen {
  private xy: number[] = [];
  private layers: string[] = [];
  private weights: number[] = [];
  private markIndex: Record<string, number> = {};
  private layer = "base";
  private weight = 1;
  private heading = 0;
  private frame: Frame = { x: 0, y: 0, scale: 1 };

  /** Put the pen down. */
  start(x: number, y: number, heading = 0) {
    this.heading = heading;
    this.push(x, y);
    return this;
  }

  /**
   * Curve to a point, arriving at `heading`. `pull` is how far the curve keeps
   * going in its current direction before bending (0.1 tight … 0.8 lazy).
   */
  to(x: number, y: number, heading: number, pull = 0.42, pullIn = pull) {
    const [x0, y0] = this.last();
    const dist = Math.hypot(x - x0, y - y0);
    const a = this.heading * RAD;
    const b = heading * RAD;
    const c1x = x0 + Math.cos(a) * dist * pull;
    const c1y = y0 + Math.sin(a) * dist * pull;
    const c2x = x - Math.cos(b) * dist * pullIn;
    const c2y = y - Math.sin(b) * dist * pullIn;
    const steps = Math.max(10, Math.min(72, Math.round((dist * this.frame.scale) / 9)));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      const w0 = u * u * u;
      const w1 = 3 * u * u * t;
      const w2 = 3 * u * t * t;
      const w3 = t * t * t;
      this.push(w0 * x0 + w1 * c1x + w2 * c2x + w3 * x, w0 * y0 + w1 * c1y + w2 * c2y + w3 * y);
    }
    this.heading = heading;
    return this;
  }

  /** Straight line; leaves the pen facing along it. */
  line(x: number, y: number) {
    const [x0, y0] = this.last();
    const dist = Math.hypot(x - x0, y - y0);
    if (dist < 0.01) return this;
    this.heading = Math.atan2(y - y0, x - x0) / RAD;
    // Points along the way, so that it can still bend when it is struck.
    const steps = Math.ceil((dist * this.frame.scale) / 16);
    for (let i = 1; i <= steps; i++) this.push(x0 + ((x - x0) * i) / steps, y0 + ((y - y0) * i) / steps);
    return this;
  }

  /** Change direction on the spot (a corner or cusp). */
  turn(heading: number) {
    this.heading = heading;
    return this;
  }

  /**
   * A cursive loop that starts and ends facing the current heading.
   * `side` 1 turns clockwise on screen, -1 counter-clockwise; `drift` is how far
   * the loop travels along the heading while turning.
   */
  loop(radius: number, side: 1 | -1 = 1, drift = 0) {
    const [x0, y0] = this.last();
    const h = this.heading * RAD;
    const steps = 44;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const a = t * Math.PI * 2;
      const forward = Math.sin(a) * radius + drift * t;
      const across = (1 - Math.cos(a)) * radius * side;
      this.push(
        x0 + Math.cos(h) * forward - Math.sin(h) * across,
        y0 + Math.sin(h) * forward + Math.cos(h) * across,
      );
    }
    return this;
  }

  /** Follow any function of t ∈ [0, 1]. */
  trace(fn: (t: number) => [number, number], steps = 60) {
    const from = this.xy.length ? 1 : 0;
    for (let i = from; i <= steps; i++) this.push(...fn(i / steps));
    const [ax, ay] = fn(1 - 1 / steps);
    const [bx, by] = fn(1);
    this.heading = Math.atan2(by - ay, bx - ax) / RAD;
    return this;
  }

  /** Curve smoothly onto the start of a function, then follow it. */
  into(fn: (t: number) => [number, number], steps = 60, pull = 0.45) {
    const [ax, ay] = fn(0);
    const [bx, by] = fn(0.5 / steps);
    this.to(ax, ay, Math.atan2(by - ay, bx - ax) / RAD, pull);
    return this.trace(fn, steps);
  }

  /** Name the current position. */
  mark(name: string) {
    this.markIndex[name] = this.layers.length - 1;
    return this;
  }

  /** Everything drawn from here on belongs to this layer. */
  on(layer: string) {
    this.layer = layer;
    return this;
  }

  /** Press harder or lighter from here on. The change is eased in. */
  press(weight: number) {
    this.weight = weight;
    return this;
  }

  /** Draw in a local coordinate system placed at (x, y) and scaled. */
  within(frame: Frame, draw: (pen: this) => void) {
    const outer = this.frame;
    this.frame = frame;
    draw(this);
    this.frame = outer;
    return this;
  }

  /** Current position, in the active coordinate system. */
  last(): [number, number] {
    const n = this.xy.length;
    if (!n) return [0, 0];
    const { x, y, scale } = this.frame;
    return [(this.xy[n - 2] - x) / scale, (this.xy[n - 1] - y) / scale];
  }

  /** Finish the stroke. Pass a width to mirror it for right-to-left layouts. */
  finish(mirrorWidth?: number): Stroke {
    const { xy, layers } = this;
    if (mirrorWidth !== undefined) {
      for (let i = 0; i < xy.length; i += 2) xy[i] = mirrorWidth - xy[i];
    }
    const at = [0];
    for (let i = 1; i < layers.length; i++) {
      const j = i * 2;
      at.push(at[i - 1] + Math.hypot(xy[j] - xy[j - 2], xy[j + 1] - xy[j - 1]));
    }
    const marks: Record<string, number> = {};
    for (const [name, index] of Object.entries(this.markIndex)) marks[name] = at[index];
    return {
      xy,
      at,
      layer: layers,
      weight: ease(this.weights, at),
      marks,
      length: at[at.length - 1] ?? 0,
    };
  }

  private push(x: number, y: number) {
    const { frame } = this;
    this.xy.push(frame.x + x * frame.scale, frame.y + y * frame.scale);
    this.layers.push(this.layer);
    this.weights.push(this.weight);
  }
}

/** Spread sudden pressure changes over a short stretch, looking both ways. */
function ease(weights: number[], at: number[], reach = 45) {
  const out = [...weights];
  for (let i = 1; i < out.length; i++) {
    out[i] = out[i - 1] + (weights[i] - out[i - 1]) * (1 - Math.exp((at[i - 1] - at[i]) / reach));
  }
  for (let i = out.length - 2; i >= 0; i--) {
    out[i] = out[i + 1] + (out[i] - out[i + 1]) * (1 - Math.exp((at[i] - at[i + 1]) / reach));
  }
  return out;
}
