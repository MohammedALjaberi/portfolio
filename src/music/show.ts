/**
 * The show: the song holds the pen.
 *
 * Every frame it asks the song where it is, scrolls the page to the place that
 * belongs to that moment, and passes on the accents that have just sounded. The
 * loudness of the whole song is written into the line beforehand, so the line
 * that is left at the end is a recording of it. Any wheel, touch or key gives
 * the page back to the reader; the accents carry on from wherever they are.
 */
import { flushSync } from "react-dom";
import { ScrollSmoother, ScrollTrigger, gsap } from "../motion/gsap";
import { music, strike } from "../motion/pulse";
import { prefersStill, refreshSoon, scrollPosition } from "../motion/scroll";
import { leadingEnd, line, pluck } from "../motion/thread";
import { transitionView } from "../motion/viewTransition";
import usePortfolioStore from "../store/usePortfolioStore";
import { arrange, type Arrangement } from "./arrange";
import { songClock } from "./clock";
import { createImpact } from "./impact";
import { programme } from "./programme";
import { after, type Accent, type Song } from "./score";
import { playSound, sound } from "./sound";

export type ShowState = "loading" | "playing" | "paused" | "over" | "failed";

interface ShowOptions {
  song: Song;
  /** Full-window canvas for the shock waves. */
  canvas: HTMLCanvasElement;
  onState: (state: ShowState) => void;
  /** Whether the music is moving the page, or the reader is. */
  onLead: (leads: boolean) => void;
  /** Every frame: the second the song is at, and how hard it was just struck. */
  onFrame: (time: number, punch: number) => void;
}

export type Show = ReturnType<typeof startShow>;

/**
 * How firmly the page is drawn to where the song is. After a jump it takes about
 * a second to get there; when somebody drags along the song it is right behind.
 */
const PULL = { jump: 4.5, drag: 9 };
/** Seconds the sound waits before it follows somebody dragging along the song. */
const PATIENCE = 0.08;
/** A picture takes a frame or two to reach the screen, so it is sent off early. */
const AHEAD = 0.025;
/** Accents harder than this shake the page as well as the line. */
const HARD = 0.6;
/** Px the page may be off from where it was put: browsers round scroll positions. */
const SLIP = 2;
/** Seconds a page needs to find its feet after the window changed. */
const UPHEAVAL = 0.8;

const SCROLL_KEYS = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Tab"];

export function startShow({ song, canvas, onState, onLead, onFrame }: ShowOptions) {
  const still = prefersStill();
  const impact = createImpact(canvas);
  const clock = songClock();
  const accentTimes = song.accents.map(({ time }) => time);

  let state: ShowState = sound.error ? "failed" : sound.paused ? "paused" : sound.readyState > 2 ? "playing" : "loading";
  let arrangement: Arrangement | null = null;
  let stale = true;
  let rewound = false;
  let next = 0;
  let punch = 0;
  let led = !still;
  let pausedForThem = false;
  /** How far the page is from where the song wants it, and how fast that changes. */
  const gap = { px: scrollPosition(), speed: 0 };
  /** Where somebody is dragging the song to, until the sound has followed. */
  let sought: number | null = null;
  /** Where the page was last put. */
  let placed: number | null = null;
  let resizedAt = -Infinity;
  let before = performance.now();

  const become = (now: ShowState) => {
    if (now === state) return;
    state = now;
    onState(now);
  };

  const target = () => arrangement?.scrollAt(clock.time + AHEAD) ?? 0;
  /** The song or the page is suddenly somewhere else: carry on from here. */
  const catchUp = () => (gap.px = scrollPosition() - target());

  // --- The sound ------------------------------------------------------------
  const release = () => (music.leads = false);
  const reactions = {
    playing: () => {
      if (state !== "playing") catchUp();
      become("playing");
    },
    waiting: () => become("loading"),
    pause: () => sound.ended || become("paused"),
    ended: () => {
      become("over");
      release();
    },
    error: () => {
      become("failed");
      release();
    },
  };

  /** Go to another moment, without playing what lies in between. */
  const jump = (time: number) => {
    clock.time = time;
    next = after(accentTimes, time);
    catchUp();
    if (time < (song.drop ?? 0) && store().ownTheme) flip(store().returnTheme);
  };
  const bringSound = gsap.delayedCall(PATIENCE, () => {
    if (sought !== null) sound.currentTime = sought;
    sought = null;
  });
  const toggle = () => {
    if (!sound.paused) return sound.pause();
    // Once more, from the top.
    if (state === "over") music.leads = !still;
    playSound();
  };

  // --- Who moves the page ---------------------------------------------------
  const takeOver = (event: Event) => {
    if (event instanceof WheelEvent && Math.abs(event.deltaY) < 3) return;
    if (event instanceof KeyboardEvent && !SCROLL_KEYS.includes(event.key)) return;
    if ((event.target as Element).closest?.("[data-music]")) return;
    release();
  };
  /**
   * The scrollbar or find in page: they don't get here as a wheel or a touch, but
   * the page isn't where it was put.
   */
  const onScroll = () => {
    if (!music.leads || stale || placed === null || gsap.ticker.time - resizedAt < UPHEAVAL) return;
    if (Math.abs(window.scrollY - placed) > SLIP) release();
  };
  /** Turning a phone makes the browser move the page by itself. */
  const onResize = () => {
    resizedAt = gsap.ticker.time;
    if (music.leads) refreshSoon();
  };

  const scrollTo = (y: number) => {
    placed = y;
    const smoother = ScrollSmoother.get();
    if (smoother) smoother.scrollTop(y);
    else window.scrollTo(0, y);
  };

  const lead = (elapsed: number) => {
    const isThere = Math.abs(gap.px) < 1;
    if (state === "paused" && isThere) return;
    // A spring that never overshoots, and takes any number of jumps in its stride.
    const pull = sought === null ? PULL.jump : PULL.drag;
    const push = gap.speed + pull * gap.px;
    const fading = Math.exp(-pull * elapsed);
    gap.px = (gap.px + push * elapsed) * fading;
    gap.speed = (gap.speed - pull * push * elapsed) * fading;
    scrollTo(target() + gap.px);
    if (!rewound && isThere) {
      rewound = true;
      setTheScene();
    }
  };

  // --- Arranging ------------------------------------------------------------
  const rearrange = () => {
    const stops = programme();
    if (!stops) return;
    stale = false;
    arrangement = arrange(stops, song);
    engrave(arrangement, song);
    catchUp();
  };
  const onRefresh = () => {
    stale = true;
  };

  // --- What happens on an accent --------------------------------------------
  const store = usePortfolioStore.getState;
  const flip = (change: () => void) => {
    transitionView("theme", () => flushSync(change), leadingEnd().tipInView());
  };
  const play = (accent: Accent) => {
    pluck(accent);
    strike(accent);
    punch = Math.max(punch, accent.power);
    if (accent.power > HARD) {
      const tip = leadingEnd().tipInView();
      const margin = 60;
      const inView =
        tip.x > -margin && tip.x < window.innerWidth + margin && tip.y > -margin && tip.y < window.innerHeight + margin;
      if (inView) impact.strike(tip, accent);
    }
    if (accent.moment === "drop" && !store().ownTheme) flip(store().borrowTheme);
    if (accent.moment === "finale" && store().ownTheme) flip(store().returnTheme);
  };

  // --- Every frame ----------------------------------------------------------
  const tick = () => {
    const now = performance.now();
    const elapsed = Math.min(1, (now - before) / 1000);
    before = now;

    const sounding = state === "playing";
    if (sounding && sought === null && clock.follow(sound.currentTime, elapsed)) jump(clock.time);
    if (still) return onFrame(clock.time, 0);

    music.on = sounding;
    const energy = sounding ? song.energyAt(clock.time) : 0;
    music.energy += (energy - music.energy) * (1 - Math.exp(-elapsed / 0.09));
    music.beat = song.beatAt(clock.time);
    if (stale) rearrange();
    if (music.leads) lead(elapsed);
    if (led !== music.leads) onLead((led = music.leads));
    while (sounding && accentTimes[next] <= clock.time + AHEAD) play(song.accents[next++]);
    punch *= Math.exp(-elapsed / 0.12);
    onFrame(clock.time, punch);
  };

  // A tab nobody is looking at shouldn't be making sound.
  const onVisibility = () => {
    if (document.hidden) {
      pausedForThem = state === "playing";
      sound.pause();
    } else if (pausedForThem) {
      playSound();
    }
  };

  music.leads = !still;
  onLead(!still);
  onState(state);
  Object.entries(reactions).forEach(([type, react]) => sound.addEventListener(type, react));
  gsap.ticker.add(tick, false, true);
  ScrollTrigger.addEventListener("refresh", onRefresh);
  document.addEventListener("visibilitychange", onVisibility);
  const hands = ["wheel", "touchmove", "keydown"] as const;
  hands.forEach((type) => window.addEventListener(type, takeOver, { passive: true }));
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize);

  return {
    toggle,
    seek(time: number) {
      if (state === "over") {
        sound.currentTime = time;
        return toggle();
      }
      sought = time;
      jump(time);
      bringSound.restart(true);
    },
    /** Let the music move the page again. */
    follow() {
      gap.speed = 0;
      catchUp();
      placed = null;
      music.leads = true;
      if (sound.paused) playSound();
    },
    close() {
      gsap.ticker.remove(tick);
      bringSound.kill();
      Object.entries(reactions).forEach(([type, react]) => sound.removeEventListener(type, react));
      ScrollTrigger.removeEventListener("refresh", onRefresh);
      document.removeEventListener("visibilitychange", onVisibility);
      hands.forEach((type) => window.removeEventListener(type, takeOver));
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      Object.assign(music, { on: false, leads: false, energy: 0, beat: 0 });
      impact.destroy();
      if (store().ownTheme) store().returnTheme();
    },
  };
}

/** Back at the top: entrances that have been seen already will play again. */
function setTheScene() {
  for (const { animation, vars, progress } of ScrollTrigger.getAll()) {
    if (animation && !vars.scrub && !progress) animation.pause(0);
  }
}

/** Px between two readings of the pressure along the line. */
const GRAIN = 6;

/**
 * Write the song into the line: at every point, how loud it was when the pen
 * passed. Quiet stretches are a hairline, and every hard accent leaves a blot.
 * The sections share one stroke, so nothing shows where they meet.
 */
function engrave({ scrollAt }: Arrangement, song: Song) {
  const threads = line.filter((thread) => thread.guide);
  /** How much of the whole page's line is drawn at a given moment. */
  const drawnAt = (time: number) => {
    const y = scrollAt(time);
    return threads.reduce((sum, thread) => sum + thread.lengthAt(y), 0);
  };
  const total = threads.reduce((sum, thread) => sum + thread.length, 0);
  const pressure = new Float32Array(Math.ceil(total / GRAIN) + 2);

  const pace = 1 / 20;
  let time = 0;
  let drawn = drawnAt(0);
  for (let i = 0; i < pressure.length; i++) {
    while (drawn < i * GRAIN && time < song.finale) drawn = drawnAt((time += pace));
    pressure[i] = 0.45 + 1.05 * song.energyAt(time);
  }
  for (const accent of song.accents) {
    if (accent.power < 0.3) continue;
    const at = drawnAt(accent.time) / GRAIN;
    const spread = 2 + 3.5 * accent.power;
    for (let i = Math.max(0, Math.ceil(at - 3 * spread)); i < Math.min(pressure.length, at + 3 * spread); i++) {
      const blot = 0.45 + 1.8 * accent.power * Math.exp(-0.5 * ((i - at) / spread) ** 2);
      pressure[i] = Math.max(pressure[i], blot);
    }
  }

  let start = 0;
  for (const thread of threads) {
    const offset = start;
    thread.engrave((length) => {
      const i = Math.min(pressure.length - 2, (offset + length) / GRAIN);
      const whole = Math.floor(i);
      return pressure[whole] + (pressure[whole + 1] - pressure[whole]) * (i - whole);
    });
    start += thread.length;
  }
}
