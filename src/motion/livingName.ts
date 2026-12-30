/**
 * The name in the hero, moving the way its script moves.
 *
 * Latin letters gain and lose weight (Onest is a variable font). Arabic letters
 * are joined, so instead the strokes between them stretch: kashida, the way
 * calligraphers have always justified a line.
 */
import { gsap } from "./gsap";
import { music, onHit } from "./pulse";

export interface LivingName {
  /** Play the entrance. */
  enter: () => void;
  /** 0 = as typeset, 1 = all of its ink has gone into the line. */
  drain: (amount: number) => void;
  /** Pointer position in the viewport, or null once it has left. */
  point: (at: { x: number; y: number } | null) => void;
  /** Re-measure after the font size or the font itself has changed. */
  measure: () => void;
  destroy: () => void;
}

/**
 * Every new weight makes the browser build another instance of the font, which
 * is slow on phones. Steps of 20 are about half a pixel of ink, too small to
 * see, and few enough to be reused.
 */
export const WEIGHT_STEP = 20;
const toStep = gsap.utils.snap(WEIGHT_STEP);

const HAIRLINE = 100;
const LIGHT = 340;
const REST = 800;
const HEAVY = 900;

/** How long an accent keeps ringing in a row of letters, in seconds. */
const RINGING = 1;

/**
 * Lets a row of letters sing along. A row is played like a keyboard: low notes
 * land at its start and high ones at its end, and each accent spreads out from
 * where it landed. Does nothing while the row is off screen or the music is off.
 */
function choir(root: Element, onAccent?: () => void) {
  let strikes: { at: number; power: number; age: number }[] = [];
  let visible = false;
  let joined = 0;
  const seen = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting));
  seen.observe(root);
  const stop = onHit(({ power, tone }) => {
    if (!visible) return;
    strikes.push({ at: tone, power, age: 0 });
    onAccent?.();
  });
  return {
    /** How much of the music is in the letters: 0 none, 1 all. */
    get joined() {
      return joined;
    },
    step(delta: number) {
      const dt = Math.min(delta, 60) / 1000;
      joined += ((music.on && visible ? 1 : 0) - joined) * (1 - Math.exp(-dt / 0.35));
      if (joined < 0.004) joined = 0;
      if (strikes.length) strikes = strikes.filter((strike) => (strike.age += dt) < RINGING);
    },
    /** How hard the letter at `order` (0 first … 1 last) is being struck, 0…1. */
    at(order: number) {
      let hardest = 0;
      for (const { at, power, age } of strikes) {
        const since = age - Math.abs(order - at) * 0.45;
        if (since > 0) hardest = Math.max(hardest, power * Math.exp(-since / 0.2));
      }
      return hardest;
    },
    stop() {
      seen.disconnect();
      stop();
    },
  };
}

export function weightName(root: HTMLElement): LivingName {
  const letters = [...root.querySelectorAll<HTMLElement>(".letter")].map((el, i, all) => ({
    el,
    order: i / Math.max(1, all.length - 1),
    weight: HAIRLINE,
    shown: 0,
    arrived: 0,
    near: 0,
    x: 0,
    y: 0,
  }));
  const voice = choir(root);
  let pointer: { x: number; y: number } | null = null;
  let lens = 0;
  let drained = 0;
  let reach = 1;

  const show = (l: (typeof letters)[number]) => {
    l.shown = toStep(l.weight);
    l.el.style.fontWeight = String(l.shown);
  };

  const measure = () => {
    // Neighbours shift as letters change weight, so distances are always taken
    // from the resting layout. Otherwise the lens would chase itself.
    letters.forEach((l) => (l.el.style.fontWeight = String(REST)));
    const box = root.getBoundingClientRect();
    letters.forEach((l) => {
      const r = l.el.getBoundingClientRect();
      l.x = r.left + r.width / 2 - box.left;
      l.y = r.top + r.height / 2 - box.top;
    });
    letters.forEach(show);
    reach = parseFloat(getComputedStyle(root).fontSize) * 1.7;
  };

  const tick = (_time: number, delta: number) => {
    const follow = 1 - Math.exp(-delta / 85);
    lens += ((pointer ? 1 : 0) - lens) * follow;
    voice.step(delta);
    // The name is as heavy as the song is loud.
    const rest = REST + (LIGHT + (REST - LIGHT) * music.energy * 0.6 - REST) * voice.joined;
    if (pointer) {
      const box = root.getBoundingClientRect();
      for (const l of letters) {
        const d = Math.hypot(pointer.x - box.left - l.x, (pointer.y - box.top - l.y) * 0.7);
        l.near = Math.exp(-((d / reach) ** 2));
      }
    }
    for (const l of letters) {
      const underLens = LIGHT + (HEAVY - LIGHT) * l.near;
      const gone = gsap.utils.clamp(0, 1, drained * 1.8 - l.order * 0.8);
      let target = rest + (underLens - rest) * lens;
      if (voice.joined) target += (HEAVY - target) * voice.at(l.order);
      target += (HAIRLINE - target) * gone;
      target = HAIRLINE + (target - HAIRLINE) * l.arrived;
      l.weight += (target - l.weight) * follow;
      if (toStep(l.weight) !== l.shown) show(l);
    }
  };

  measure();
  gsap.ticker.add(tick);
  return {
    enter: () => {
      gsap.to(letters, { arrived: 1, duration: 0.95, stagger: 0.028, ease: "power2.out" });
    },
    drain: (amount) => (drained = amount),
    point: (at) => (pointer = at),
    measure,
    destroy: () => {
      gsap.ticker.remove(tick);
      voice.stop();
      letters.forEach((l) => l.el.style.removeProperty("font-weight"));
    },
  };
}

/**
 * Headings join in too, with their weight in Latin and by growing from the
 * baseline in Arabic. They only wake up for an accent and go back to sleep.
 */
export function singingTitle(root: HTMLElement, isReady: () => boolean) {
  const letters = [...root.querySelectorAll<HTMLElement>(".letter")];
  const pieces = letters.length ? letters : [...root.querySelectorAll<HTMLElement>(".word")];
  const shown = pieces.map(() => 0);
  let awake = false;
  const paint = (el: HTMLElement, i: number, value: number) => {
    if (value === shown[i]) return;
    shown[i] = value;
    if (letters.length) el.style.fontWeight = value ? String(value) : "";
    else el.style.scale = value ? String(value) : "";
  };
  const tick = (_time: number, delta: number) => {
    voice.step(delta);
    pieces.forEach((el, i) => {
      const struck = voice.at(i / Math.max(1, pieces.length - 1));
      if (letters.length) {
        const rest = 700 - 320 * voice.joined;
        paint(el, i, voice.joined ? toStep(rest + (HEAVY - rest) * struck) : 0);
      } else {
        paint(el, i, struck > 0.01 ? Math.round((1 + 0.12 * struck) * 200) / 200 : 0);
      }
    });
    if (!voice.joined) {
      awake = false;
      gsap.ticker.remove(tick);
    }
  };
  const voice = choir(root, () => {
    if (awake || !isReady()) return;
    awake = true;
    gsap.ticker.add(tick);
  });
  return () => {
    gsap.ticker.remove(tick);
    voice.stop();
    pieces.forEach((el, i) => paint(el, i, 0));
  };
}

const TATWEEL = "\u0640";
/** Past four, the typeface runs out of drawn curves and the joins go flat. */
const LONGEST = 4;

/** From no kashida, to the lengths that were typed, to as long as looks good. */
function kashidaSteps(typed: number[]) {
  const steps = [typed.map(() => 0)];
  const growTo = (goal: number[]) => {
    for (;;) {
      const now = steps[steps.length - 1];
      const behind = goal.map((g, i) => (g > now[i] ? (g - now[i]) / g : 0));
      const most = Math.max(0, ...behind);
      if (!most) return;
      const slot = behind.indexOf(most);
      steps.push(now.map((n, i) => (i === slot ? n + 1 : n)));
    }
  };
  growTo(typed);
  const rest = steps.length - 1;
  growTo(typed.map((n) => Math.max(n, LONGEST)));
  return { steps, rest };
}

export function kashidaName(root: HTMLElement): LivingName {
  const words = [...root.querySelectorAll<HTMLElement>(".name-word")].map((box) => {
    const ink = box.firstElementChild as HTMLElement;
    const typed = ink.textContent ?? "";
    const parts = typed.split(/\u0640+/);
    const runs = (typed.match(/\u0640+/g) ?? []).map((run) => run.length);
    const { steps, rest } = kashidaSteps(runs);
    const texts = steps.map((counts) =>
      parts.map((part, i) => part + TATWEEL.repeat(counts[i] ?? 0)).join(""),
    );
    return { box, ink, typed, texts, rest, widths: [1], x: 0, value: 0, speed: 0, shown: -1, near: 0 };
  });
  const voice = choir(root);
  let pointer: { x: number; y: number } | null = null;
  let height = 1;
  let entered = false;
  let drained = 0;

  /**
   * The typeface only has whole kashidas. Between two of them, show the nearer
   * one and scale it by the few percent that are missing.
   */
  const write = (w: (typeof words)[number]) => {
    const top = w.widths.length - 1;
    const value = gsap.utils.clamp(0, top, w.value);
    const low = Math.min(top, Math.floor(value));
    const high = Math.min(top, low + 1);
    const width = w.widths[low] + (w.widths[high] - w.widths[low]) * (value - low);
    const level = Math.round(value);
    if (level !== w.shown) {
      w.shown = level;
      w.ink.textContent = w.texts[level];
    }
    w.ink.style.transform = `scaleX(${(width / w.widths[level]).toFixed(4)})`;
    w.box.style.width = `${width.toFixed(2)}px`;
  };

  const measure = () => {
    for (const w of words) {
      w.box.style.width = "auto";
      w.ink.style.transform = "none";
      w.widths = w.texts.map((text) => {
        w.ink.textContent = text;
        return w.ink.offsetWidth || 1;
      });
      w.shown = -1;
      write(w);
    }
    const box = root.getBoundingClientRect();
    height = box.height;
    for (const w of words) {
      const r = w.box.getBoundingClientRect();
      w.x = r.left + r.width / 2 - box.left;
    }
  };

  const tick = (_time: number, delta: number) => {
    const dt = Math.min(delta, 32) / 1000;
    const box = pointer && root.getBoundingClientRect();
    voice.step(delta);
    words.forEach((w, i) => {
      const longest = w.texts.length - 1;
      if (!longest) return;
      w.near = 0;
      if (pointer && box) {
        const dx = (pointer.x - box.left - w.x) / (w.widths[w.rest] * 0.62);
        const dy = (pointer.y - box.top - height / 2) / (height * 0.95);
        w.near = Math.exp(-(dx * dx + dy * dy));
      }
      let rest = w.rest * (1 - drained);
      let pull = w.near;
      if (voice.joined) {
        // Joined letters can't change weight one by one: a loud note is held longer.
        rest *= 1 + (0.25 + 0.6 * music.energy - 1) * voice.joined;
        pull = Math.max(pull, voice.at(i / Math.max(1, words.length - 1)) * voice.joined);
      }
      const target = entered ? rest + (longest - rest) * pull : 0;
      // A slightly under-damped spring: ink with some give in it.
      w.speed += ((target - w.value) * 130 - w.speed * 15) * dt;
      if (Math.abs(target - w.value) < 0.004 && Math.abs(w.speed) < 0.02) {
        if (w.value !== target) {
          w.value = target;
          w.speed = 0;
          write(w);
        }
        return;
      }
      w.value += w.speed * dt;
      write(w);
    });
  };

  measure();
  gsap.ticker.add(tick);
  return {
    enter: () => (entered = true),
    drain: (amount) => (drained = amount),
    point: (at) => (pointer = at),
    measure,
    destroy: () => {
      gsap.ticker.remove(tick);
      voice.stop();
      for (const w of words) {
        w.ink.textContent = w.typed;
        w.ink.style.removeProperty("transform");
        w.box.style.removeProperty("width");
      }
    },
  };
}
