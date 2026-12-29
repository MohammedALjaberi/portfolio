/**
 * Thread: the one green line that runs through the page.
 *
 * It is drawn like broad-nib calligraphy: a flat nib held at a fixed angle is
 * swept along a path, so the stroke swells and thins as it changes direction.
 * Arabic and Latin scribes hold the nib differently, and so does this one.
 *
 * Each section owns its own stretch of the line (pinned sections move
 * independently, so one page-tall SVG can't work). Neighbouring stretches start
 * and end at the same point, which makes them read as a single stroke.
 */
import { gsap, ScrollTrigger } from "./gsap";
import { Pen, type Stroke } from "./pen";
import { music, type Hit } from "./pulse";

const SVG_NS = "http://www.w3.org/2000/svg";
/** Chunks this long are rendered once and then only shown or hidden. */
const CHUNK = 90;

const clamp = gsap.utils.clamp;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Far edge in reading direction. */
  end: number;
  bottom: number;
  cx: number;
  cy: number;
}

/** Measurements in reading coordinates: x grows in the reading direction. */
export interface Room {
  W: number;
  H: number;
  rtl: boolean;
  box: (el: Element | null) => Box;
}

interface ThreadOptions {
  /** Positioned ancestor every coordinate is relative to. */
  root: HTMLElement;
  /** Draws everything not assigned to another layer, plus the head. */
  svg: SVGSVGElement;
  /** Extra places to draw, addressed with `pen.on(name)`. */
  layers?: Record<string, SVGElement>;
  /** Soft light that travels with the head of the line. */
  glow?: HTMLElement | null;
  route: (pen: Pen, room: Room) => void;
  /** Called after every (re)build, before the line is redrawn. */
  onLayout?: (thread: Thread) => void;
}

interface Chunk {
  from: number;
  to: number;
  first: number;
  last: number;
  host: SVGElement;
  el: SVGPathElement;
  d: string;
}

/** How scrolling draws a stretch: how much of it is there at a point in a trigger. */
interface Guide {
  trigger: ScrollTrigger;
  lengthAt: (progress: number) => number;
  /** For when something other than scrolling moves the tip. */
  redraw?: () => void;
}

/** A pluck on its way back up the line, seen from one stretch of it. */
interface Wave {
  /** Where its middle is, in px along this stretch. */
  at: number;
  /** Half of its width, roughly. */
  spread: number;
  /** Radians per px. */
  pitch: number;
  strength: number;
}

const STILL_WATER: Wave[] = [];

export class Thread {
  length = 0;
  drawn = 0;
  marks: Record<string, number> = {};
  /** Set by the scene. The music uses it to find where to scroll to. */
  guide?: Guide;

  private stroke: Stroke = { xy: [], at: [0], layer: [], weight: [], marks: {}, length: 0 };
  private chunks: Chunk[] = [];
  private shown = 0;
  private nib: [number, number] = [0, 0];
  private pressure?: (length: number) => number;
  private waves = STILL_WATER;
  private bent = new Set<Chunk>();
  private readonly tip: SVGPathElement;
  private readonly head: SVGGElement;
  private readonly handles: SVGGElement;
  private readonly nuqta: SVGRectElement;
  private speed = 0;
  private lastDrawn = 0;
  private headOn = false;

  constructor(private readonly o: ThreadOptions) {
    this.tip = path();
    this.head = document.createElementNS(SVG_NS, "g");
    this.head.setAttribute("class", "thread-head");
    // A nuqta: the diamond dot calligraphers measure with, and also what a
    // vector anchor point looks like. The Bézier handles come out with speed.
    this.head.innerHTML =
      '<g class="thread-handles"><line x1="-1" x2="1"/><circle cx="-1" r="3.5"/><circle cx="1" r="3.5"/></g>' +
      '<rect class="thread-nuqta" x="-7" y="-7" width="14" height="14" transform="rotate(45)"/>';
    this.handles = this.head.firstElementChild as SVGGElement;
    this.nuqta = this.head.lastElementChild as SVGRectElement;
    this.head.style.visibility = "hidden";
  }

  /** The section this stretch belongs to. */
  get section() {
    return this.o.root.closest("section")!;
  }

  /** Measure, route and render. Safe to call as often as the layout changes. */
  layout() {
    const { root, svg, route, onLayout } = this.o;
    const rtl = getComputedStyle(root).direction === "rtl";
    const W = root.offsetWidth;
    const H = root.offsetHeight;

    const pen = new Pen();
    route(pen, { W, H, rtl, box: (el) => measure(el, root, rtl ? W : null) });
    this.stroke = pen.finish(rtl ? W : undefined);
    this.length = this.stroke.length;
    this.marks = this.stroke.marks;

    const width = clamp(7, 13, window.innerWidth * 0.0082);
    const angle = ((rtl ? 66 : 40) * Math.PI) / 180;
    this.nib = [(Math.cos(angle) * width) / 2, (-Math.sin(angle) * width) / 2];

    this.ink();
    svg.append(this.tip, this.head);
    onLayout?.(this);
  }

  /**
   * Write the loudness of a song into the line: `pressure` is how hard the pen
   * was pressed at each point. Without it the line goes back to an even stroke.
   */
  engrave(pressure?: (length: number) => number) {
    if (!pressure && !this.pressure) return;
    this.pressure = pressure;
    this.ink();
    this.draw(this.drawn);
  }

  /** The scroll position at which the line reaches a given length. */
  scrollAt(length: number) {
    if (!this.guide) return 0;
    const { trigger, lengthAt } = this.guide;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      if (lengthAt(mid) < length) lo = mid;
      else hi = mid;
    }
    return trigger.start + hi * (trigger.end - trigger.start);
  }

  /** How much of the line is drawn at a scroll position. */
  lengthAt(scroll: number) {
    if (!this.guide) return this.length;
    const { trigger, lengthAt } = this.guide;
    return lengthAt(clamp(0, 1, (scroll - trigger.start) / (trigger.end - trigger.start || 1)));
  }

  /** Show the first `length` px of the line. */
  draw(length: number) {
    const len = clamp(0, this.length, length);
    const { chunks, tip } = this;
    while (this.shown < chunks.length && chunks[this.shown].to <= len) {
      chunks[this.shown++].el.style.visibility = "visible";
    }
    while (this.shown > 0 && chunks[this.shown - 1].to > len) {
      chunks[--this.shown].el.style.visibility = "hidden";
    }
    const current = chunks[this.shown];
    if (current && len > current.from) {
      if (tip.parentNode !== current.host) current.host.append(tip);
      tip.setAttribute("d", this.ribbon(current.first, this.indexAt(len), len, true));
    } else {
      tip.removeAttribute("d");
    }
    this.drawn = len;
    this.showHead(len > 0.5 && len < this.length - 0.5);
  }

  /** Point and heading (degrees) at a distance along the line. */
  pointAt(length: number) {
    const { xy, at } = this.stroke;
    if (at.length < 2) return { x: 0, y: 0, angle: 0 };
    const len = clamp(0, this.length, length);
    const i = Math.min(this.indexAt(len), at.length - 2);
    const t = (len - at[i]) / (at[i + 1] - at[i] || 1);
    const [ax, ay, bx, by] = [xy[i * 2], xy[i * 2 + 1], xy[i * 2 + 2], xy[i * 2 + 3]];
    return {
      x: ax + (bx - ax) * t,
      y: ay + (by - ay) * t,
      angle: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI,
    };
  }

  /**
   * How far along the line you are after covering a fraction of the trip along
   * one axis. Stretches that don't advance on that axis (loops, sideways runs)
   * still get time in proportion to `floor`, so nothing is drawn in a jump.
   */
  pace(axis: "x" | "y", from = 0, to = this.length, floor = 0.25) {
    const { xy, at } = this.stroke;
    const sign = axis === "x" && getComputedStyle(this.o.root).direction === "rtl" ? -1 : 1;
    const offset = axis === "x" ? 0 : 1;
    const a = this.indexAt(from);
    const b = Math.min(at.length - 1, this.indexAt(to) + 1);
    const sum = [0];
    for (let i = a + 1; i <= b; i++) {
      const step = at[i] - at[i - 1];
      const advance = (xy[i * 2 + offset] - xy[i * 2 - 2 + offset]) * sign;
      sum.push(sum[sum.length - 1] + Math.max(advance, step * floor));
    }
    const total = sum[sum.length - 1] || 1;
    return (progress: number) => {
      const target = clamp(0, 1, progress) * total;
      const i = Math.min(search(sum, target), sum.length - 2);
      if (i < 0) return from;
      const t = (target - sum[i]) / (sum[i + 1] - sum[i] || 1);
      return clamp(from, to, at[a + i] + (at[a + i + 1] - at[a + i]) * t);
    };
  }

  /**
   * How long the line should be for its tip to be level with some height. The
   * line also runs sideways and back up, and has to keep growing while it does,
   * by at least `floor` px of height for every px of line. So the tip can't stay
   * level all the time, but it strays as little as possible: it gets ahead before
   * a detour as far as it falls behind during one, but never by more than `room`.
   */
  follow(floor: number, room: number) {
    const { xy, at } = this.stroke;
    const last = at.length - 1;
    if (last < 1) return () => 0;
    const y = (i: number) => xy[i * 2 + 1];
    const slope = Math.max(0.01, Math.min(floor, (0.8 * (y(last) - y(0))) / this.length));
    const rise = (i: number) => y(i) - slope * at[i];
    /** The least it will rise to from here on. */
    const ahead = at.map(() => Infinity);
    for (let i = last; i >= 0; i--) ahead[i] = Math.min(rise(i), ahead[i + 1] ?? Infinity);
    let most = -Infinity;
    let least = -Infinity;
    const levels = at.map((length, i) => {
      most = Math.max(most, rise(i));
      // Sections begin and end close to the edge of the screen: less room there.
      least = Math.max(least, rise(i) - clamp(0, room, 0.35 * Math.min(y(i) - y(0), y(last) - y(i))));
      return slope * length + clamp(rise(0), rise(last), Math.max((most + ahead[i]) / 2, least));
    });
    return (height: number) => {
      const i = Math.min(last - 1, search(levels, height));
      const t = clamp(0, 1, (height - levels[i]) / (levels[i + 1] - levels[i]));
      return at[i] + (at[i + 1] - at[i]) * t;
    };
  }

  /**
   * Let the waves pass through. Only the pieces they touch are redrawn, and
   * each one is put back as it was when they have moved on.
   */
  ripple(waves: Wave[]) {
    if (!waves.length && this.waves === STILL_WATER) return;
    const near = waves.filter(({ at, spread }) => at > -3 * spread && at < this.drawn + 3 * spread);
    const calm = this.bent;
    this.waves = near.length ? near : STILL_WATER;
    this.bent = new Set();
    for (let i = 0; near.length && i < this.shown; i++) {
      const chunk = this.chunks[i];
      if (!near.some(({ at, spread }) => at > chunk.from - 3 * spread && at < chunk.to + 3 * spread)) continue;
      chunk.el.setAttribute("d", this.ribbon(chunk.first, chunk.last, undefined, true));
      this.bent.add(chunk);
      calm.delete(chunk);
    }
    calm.forEach((chunk) => chunk.el.setAttribute("d", chunk.d));
    // The last piece is unfinished, so it has to be drawn again anyway.
    const current = this.chunks[this.shown];
    if (current && this.drawn > current.from) {
      this.tip.setAttribute("d", this.ribbon(current.first, this.indexAt(this.drawn), this.drawn, true));
    }
  }

  /** How far the passing waves have moved the line at some point, and how much they swell it. */
  swayAt(length: number) {
    if (!this.waves.length) return { x: 0, y: 0, swell: 0 };
    const { xy, at } = this.stroke;
    const i = clamp(0, at.length - 2, this.indexAt(length));
    const run = at[i + 1] - at[i] || 1;
    const { across, swell } = pull(this.waves, length);
    return {
      x: (-across * (xy[i * 2 + 3] - xy[i * 2 + 1])) / run,
      y: (across * (xy[i * 2 + 2] - xy[i * 2])) / run,
      swell,
    };
  }

  /** Where the tip of the line is in the window right now. */
  tipInView() {
    const { x, y, angle } = this.pointAt(this.drawn);
    const box = this.o.root.getBoundingClientRect();
    return { x: box.left + x, y: box.top + y, angle };
  }

  /** Rebuild on every ScrollTrigger refresh. Returns a cleanup. */
  live(render: () => void) {
    const rebuild = () => {
      this.layout();
      render();
    };
    ScrollTrigger.addEventListener("refresh", rebuild);
    rebuild();
    line.push(this);
    line.sort((a, b) => (a.section.compareDocumentPosition(b.section) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    return () => {
      line.splice(line.indexOf(this), 1);
      ScrollTrigger.removeEventListener("refresh", rebuild);
      this.destroy();
    };
  }

  destroy() {
    this.showHead(false);
    this.chunks.forEach((c) => c.el.remove());
    this.chunks = [];
    this.shown = 0;
    this.tip.remove();
    this.head.remove();
  }

  private showHead(on: boolean) {
    if (on !== this.headOn) {
      this.headOn = on;
      this.head.style.visibility = on ? "visible" : "hidden";
      if (on) {
        this.lastDrawn = this.drawn;
        gsap.ticker.add(this.moveHead);
        this.moveHead();
      } else {
        gsap.ticker.remove(this.moveHead);
      }
      if (this.o.glow) gsap.to(this.o.glow, { autoAlpha: on ? 1 : 0, duration: 0.6, overwrite: "auto" });
    }
  }

  private moveHead = () => {
    const { x, y, angle } = this.pointAt(this.drawn);
    const host = this.chunks[Math.min(this.shown, this.chunks.length - 1)]?.host;
    if (host && this.head.parentNode !== host) host.append(this.head);
    this.speed += (Math.abs(this.drawn - this.lastDrawn) - this.speed) * 0.12;
    this.lastDrawn = this.drawn;
    const sway = this.swayAt(this.drawn);
    this.head.setAttribute("transform", `translate(${(x + sway.x).toFixed(1)} ${(y + sway.y).toFixed(1)})`);
    if (music.on || beat.punch > 0.01) {
      const size = 1 + 0.25 * music.energy + 1.5 * beat.punch;
      this.nuqta.setAttribute("transform", `rotate(${(45 + beat.turn).toFixed(1)}) scale(${size.toFixed(2)})`);
    }

    const reach = Math.min(58, this.speed * 2.6);
    this.handles.style.visibility = reach > 9 ? "inherit" : "hidden";
    if (reach > 9) {
      this.handles.setAttribute("transform", `rotate(${angle.toFixed(1)})`);
      const [bar, back, front] = this.handles.children;
      bar.setAttribute("x1", (-reach).toFixed(1));
      bar.setAttribute("x2", reach.toFixed(1));
      back.setAttribute("cx", (-reach).toFixed(1));
      front.setAttribute("cx", reach.toFixed(1));
    }
    if (this.o.glow) {
      const size = music.on ? 0.8 + 0.5 * music.energy + 0.6 * beat.punch : 1;
      this.o.glow.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${size.toFixed(3)})`;
    }
  };

  /** Cut the stroke into pieces, each drawn once at the pressure it was given. */
  private ink() {
    const { svg, layers } = this.o;
    this.chunks.forEach((c) => c.el.remove());
    this.chunks = this.split((name) => layers?.[name] ?? svg);
    this.bent.clear();
    this.shown = 0;
  }

  /** Last point at or before a distance. */
  private indexAt(length: number) {
    return search(this.stroke.at, length);
  }

  private split(hostOf: (layer: string) => SVGElement) {
    const { at, layer } = this.stroke;
    const chunks: Chunk[] = [];
    let first = 0;
    for (let i = 1; i < at.length; i++) {
      const isLast = i === at.length - 1;
      const changesLayer = layer[i + 1] !== layer[i];
      if (!isLast && !changesLayer && at[i] - at[first] < CHUNK) continue;
      const el = path();
      const d = this.ribbon(first, i);
      el.style.visibility = "hidden";
      el.setAttribute("d", d);
      const host = hostOf(layer[i]);
      host.append(el);
      chunks.push({ from: at[first], to: at[i], first, last: i, host, el, d });
      first = i;
    }
    return chunks;
  }

  /**
   * Outline swept by the nib between two points. The outline folds over itself
   * wherever the line runs parallel to the nib, so it is cut into pieces there
   * and every piece is wound the same way; otherwise the overlaps would cancel
   * out and leave holes. `moving` includes the waves that are passing through.
   */
  private ribbon(first: number, last: number, until?: number, moving = false) {
    const { xy, at, weight } = this.stroke;
    const { pressure } = this;
    const [nx, ny] = this.nib;
    const px: number[] = [];
    const py: number[] = [];
    const pw: number[] = [];
    const put = (x: number, y: number, length: number, i: number) => {
      let w = weight[i];
      if (pressure) w *= pressure(length);
      if (moving && this.waves.length) {
        const sway = this.swayAt(length);
        x += sway.x;
        y += sway.y;
        w *= 1 + sway.swell;
      }
      px.push(x);
      py.push(y);
      pw.push(w);
    };
    for (let i = first; i <= last; i++) put(xy[i * 2], xy[i * 2 + 1], at[i], i);
    if (until !== undefined && until > at[last] && last < at.length - 1) {
      const p = this.pointAt(until);
      put(p.x, p.y, until, last);
    }

    let d = "";
    let from = 0;
    let winding = 0;
    const flush = (to: number) => {
      if (to <= from) return;
      const side = winding >= 0 ? -1 : 1;
      const edge = (i: number, k: number) =>
        `${(px[i] + nx * k * pw[i]).toFixed(1)} ${(py[i] + ny * k * pw[i]).toFixed(1)}`;
      for (let i = from; i <= to; i++) d += `${i === from ? "M" : "L"}${edge(i, side)}`;
      for (let i = to; i >= from; i--) d += `L${edge(i, -side)}`;
      d += "Z";
    };
    for (let i = 1; i < px.length; i++) {
      const side = Math.sign((px[i] - px[i - 1]) * ny - (py[i] - py[i - 1]) * nx);
      if (side && winding && side !== winding) {
        flush(i - 1);
        from = i - 1;
      }
      if (side) winding = side;
    }
    flush(px.length - 1);
    return d;
  }
}

/** Every stretch on the page, top to bottom. */
export const line: Thread[] = [];

/** The stretch that is being drawn, or was last. */
export const leadingEnd = () => line.reduce((tip, thread) => (thread.drawn > 0.5 ? thread : tip), line[0]);

/** What an accent does to the head of the line: a jolt, and a quarter turn. */
const beat = { punch: 0, turn: 0, turned: 0 };

interface Pluck {
  /** Where the tip was, measured along the whole page's line. */
  from: number;
  power: number;
  tone: number;
  age: number;
}

/** Waves run back up the line at this speed (px/s) and die away over this time. */
const WAVE_SPEED = 2000;
const WAVE_LIFE = 1.25;
let plucks: Pluck[] = [];

/**
 * Strike the line at its tip, like a string. The wave runs back towards the
 * start of the page, straight through the joins between sections.
 */
export function pluck({ power, tone }: Hit) {
  const tip = leadingEnd();
  if (!tip) return;
  beat.punch = Math.max(beat.punch, power);
  if (power > 0.3) {
    beat.turned += 90;
    gsap.to(beat, { turn: beat.turned, duration: 0.5, ease: "back.out(2.2)", overwrite: true });
  }
  if (!plucks.length) gsap.ticker.add(travel);
  const before = line.slice(0, line.indexOf(tip)).reduce((sum, thread) => sum + thread.length, 0);
  plucks.push({ from: before + tip.drawn, power, tone, age: 0 });
}

const travel = (_time: number, delta: number) => {
  const dt = Math.min(delta, 60) / 1000;
  beat.punch *= Math.exp(-dt / 0.11);
  plucks.forEach((pluck) => (pluck.age += dt));
  plucks = plucks.filter(({ age }) => age < WAVE_LIFE);
  let start = 0;
  for (const thread of line) {
    thread.ripple(
      plucks.map(({ from, power, tone, age }) => ({
        at: from - WAVE_SPEED * age - start,
        spread: 45 + 75 * power,
        pitch: (Math.PI * 2) / (210 - 110 * tone),
        strength: power * (1 - age / WAVE_LIFE) ** 1.6,
      })),
    );
    start += thread.length;
  }
  if (!plucks.length) {
    beat.punch = 0;
    gsap.ticker.remove(travel);
  }
};

/** What a set of waves does at one point: sideways movement in px, and extra ink. */
function pull(waves: Wave[], length: number) {
  let across = 0;
  let swell = 0;
  for (const { at, spread, pitch, strength } of waves) {
    const u = (length - at) / spread;
    if (u > 3 || u < -3) continue;
    const force = strength * Math.exp(-0.5 * u * u);
    across += 15 * force * Math.sin(pitch * (length - at));
    swell += 1.5 * force;
  }
  return { across, swell };
}

/** Index of the last value ≤ target in a sorted list. */
function search(sorted: number[], target: number) {
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (sorted[mid] <= target) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function path() {
  const el = document.createElementNS(SVG_NS, "path");
  el.setAttribute("class", "thread-ink");
  return el;
}

/** Layout box relative to root. Ignores transforms, so running motion can't skew it. */
function measure(el: Element | null, root: HTMLElement, mirror: number | null): Box {
  let x = 0;
  let y = 0;
  let w = 0;
  let h = 0;
  if (el instanceof HTMLElement) {
    w = el.offsetWidth;
    h = el.offsetHeight;
    let node: Element | null = el;
    while (node instanceof HTMLElement && node !== root) {
      x += node.offsetLeft;
      y += node.offsetTop;
      node = node.offsetParent;
      // offsets stop at the parent's border, so add it back
      if (node && node !== root) {
        x += node.clientLeft;
        y += node.clientTop;
      }
    }
  }
  if (mirror !== null) x = mirror - x - w;
  return { x, y, w, h, end: x + w, bottom: y + h, cx: x + w / 2, cy: y + h / 2 };
}

/** Map a list of [input, output] stops to a function, easing gently between them. */
export function through(stops: [number, number][]) {
  return (v: number) => {
    if (v <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      const [x1, y1] = stops[i];
      if (v <= x1) {
        const [x0, y0] = stops[i - 1];
        return y0 + ((v - x0) / (x1 - x0 || 1)) * (y1 - y0);
      }
    }
    return stops[stops.length - 1][1];
  };
}
