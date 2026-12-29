/**
 * The show: the song holds the pen.
 *
 * Every frame it asks the player where it is, scrolls the page to the place that
 * belongs to that moment, and passes on the accents that have just sounded. The
 * loudness of the whole song is written into the line beforehand, so the line
 * that is left at the end is a recording of it. Any wheel, touch or key gives
 * the page back to the reader; the accents carry on from wherever they are.
 */
import { flushSync } from "react-dom";
import { ScrollSmoother, ScrollTrigger, gsap } from "../motion/gsap";
import { music, strike, type Hit } from "../motion/pulse";
import { prefersStill, refreshSoon, scrollPosition } from "../motion/scroll";
import { leadingEnd, line, pluck } from "../motion/thread";
import { transitionView } from "../motion/viewTransition";
import usePortfolioStore from "../store/usePortfolioStore";
import { arrange, type Arrangement } from "./arrange";
import { songClock } from "./clock";
import { createImpact } from "./impact";
import { programme } from "./programme";
import { after, type Accent, type Song } from "./score";
import { createPlayer, type PlayerState } from "./youtube";

/**
 * `ready`: loaded, but not asked to start by itself. `waiting`: the browser wants
 * the visitor to press play in the video.
 */
export type ShowState = "loading" | "ready" | "waiting" | "playing" | "paused" | "over" | "failed";

interface ShowOptions {
  song: Song;
  /** Start as soon as the player is there. */
  autoplay: boolean;
  /** Where the video goes. */
  stage: HTMLElement;
  /** Full-window canvas for the shock waves. */
  canvas: HTMLCanvasElement;
  onState: (state: ShowState) => void;
  /** Whether the music is moving the page, or the reader is. */
  onLead: (leads: boolean) => void;
  /** Every frame: how far the song is, 0…1, and how hard it was just struck. */
  onFrame: (progress: number, punch: number) => void;
  /** The line is about to run into the video. */
  onCollision: () => void;
}

export type Show = ReturnType<typeof startShow>;

/** Seconds it takes the page to catch up with the song after a jump. */
const GLIDE = 1.4;
/** A picture takes a frame or two to reach the screen, so it is sent off early. */
const AHEAD = 0.025;
/** Accents harder than this shake the page as well as the line. */
const HARD = 0.6;
/** Px the page may be off from where it was put: browsers round scroll positions. */
const SLIP = 2;
/** Seconds a page needs to find its feet after the window changed. */
const UPHEAVAL = 0.8;
/** Px the page may jump when a new layout puts the same moment somewhere else. */
const LEAP = 30;

const SCROLL_KEYS = ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Tab"];

export function startShow({ song, autoplay, stage, canvas, onState, onLead, onFrame, onCollision }: ShowOptions) {
  const still = prefersStill();
  const impact = createImpact(canvas);
  const clock = songClock();
  const accentTimes = song.accents.map(({ time }) => time);

  let state: ShowState = "loading";
  let arrangement: Arrangement | null = null;
  let stale = true;
  let rewound = false;
  let next = 0;
  let punch = 0;
  let led = !still;
  let pausedForThem = false;
  /** Loudness as it is being heard right now, while listening to a new song. */
  let liveEnergy: number | null = null;
  let glide = { from: scrollPosition(), progress: 0 };
  /** Where the page was last put. */
  let placed: number | null = null;
  let resizedAt = -Infinity;
  let before = performance.now();

  const become = (now: ShowState) => {
    if (now === state) return;
    state = now;
    onState(now);
  };

  const catchUp = () => (glide = { from: scrollPosition(), progress: 0 });

  // --- The player -----------------------------------------------------------
  let patience: gsap.core.Tween | undefined;
  const onPlayer = (now: PlayerState) => {
    if (now === "ready") {
      if (autoplay) player.play();
      else become("ready");
      // Some browsers only allow sound after a press on the video itself.
      patience = gsap.delayedCall(4, () => state === "loading" && become("waiting"));
    } else if (now === "playing") {
      patience?.kill();
      if (state !== "playing") catchUp();
      become("playing");
    } else if (now === "paused") {
      become("paused");
    } else if (now === "over") {
      become("over");
      release();
    } else if (now === "failed") {
      patience?.kill();
      become("failed");
      release();
    }
  };
  const player = createPlayer(stage, song.video, onPlayer);

  /** An advertisement may come first; it isn't part of the show. */
  const isOurs = () => !autoplay || Math.abs(player.duration() - song.duration) < 2.5;

  // --- Who moves the page ---------------------------------------------------
  const release = () => (music.leads = false);
  const takeOver = (event: Event) => {
    if (event instanceof WheelEvent && Math.abs(event.deltaY) < 3) return;
    if (event instanceof KeyboardEvent && !SCROLL_KEYS.includes(event.key)) return;
    if ((event.target as Element).closest?.("[data-music]")) return;
    release();
  };
  /**
   * The scrollbar, find in page, or a swipe that starts on the video: none of them
   * get here as a wheel or a touch, but the page isn't where it was put.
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
    if (state === "paused" || state === "over" || state === "failed") return;
    const target = arrangement?.scrollAt(clock.time + AHEAD) ?? 0;
    glide.progress = Math.min(1, glide.progress + elapsed / GLIDE);
    const t = glide.progress;
    const eased = t * t * t * (t * (6 * t - 15) + 10);
    scrollTo(glide.from + (target - glide.from) * eased);
    if (!rewound && glide.progress === 1) {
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
    if (Math.abs(arrangement.scrollAt(clock.time + AHEAD) - scrollPosition()) > LEAP) catchUp();
  };
  const onRefresh = () => {
    stale = true;
  };

  // --- What happens on an accent --------------------------------------------
  const store = usePortfolioStore.getState;
  const flip = (change: () => void) => {
    transitionView("theme", () => flushSync(change), leadingEnd().tipInView());
  };
  const play = (accent: Accent | Hit) => {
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

    const sounding = state === "playing" && isOurs();
    if (sounding && clock.follow(player.time(), elapsed)) {
      // Somebody moved the playhead: go there, without playing what was skipped.
      next = after(accentTimes, clock.time);
      catchUp();
      if (clock.time < (song.drop ?? 0) && store().ownTheme) flip(store().returnTheme);
    }
    if (still) return onFrame(clock.time / song.duration, 0);

    music.on = sounding;
    const isNews = liveEnergy !== null && !song.knows(clock.time);
    const energy = !sounding ? 0 : isNews ? liveEnergy! : song.energyAt(clock.time);
    music.energy += (energy - music.energy) * (1 - Math.exp(-elapsed / 0.09));
    music.beat = song.beatAt(clock.time);
    if (stale) rearrange();
    if (music.leads) lead(elapsed);
    if (led !== music.leads) onLead((led = music.leads));
    while (sounding && accentTimes[next] <= clock.time + AHEAD) play(song.accents[next++]);
    punch *= Math.exp(-elapsed / 0.12);
    onFrame(clock.time / song.duration, punch);
  };

  /** Checked now and then: measuring where things are isn't free. */
  const watch = gsap.delayedCall(0.2, () => {
    watch.restart(true);
    if (!music.on || !line.length) return;
    const { x, y } = leadingEnd().tipInView();
    const card = stage.getBoundingClientRect();
    const near = 70;
    if (x > card.left - near && x < card.right + near && y > card.top - near && y < card.bottom + near) onCollision();
  });

  // A tab nobody is looking at shouldn't be making sound.
  const onVisibility = () => {
    if (document.hidden) {
      pausedForThem = state === "playing";
      player.pause();
    } else if (pausedForThem) {
      player.play();
    }
  };

  music.leads = !still;
  onLead(!still);
  makeRoom(still ? 0 : 1);
  gsap.ticker.add(tick, false, true);
  ScrollTrigger.addEventListener("refresh", onRefresh);
  document.addEventListener("visibilitychange", onVisibility);
  const hands = ["wheel", "touchmove", "keydown"] as const;
  hands.forEach((type) => window.addEventListener(type, takeOver, { passive: true }));
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize);

  return {
    /** Let the music move the page again. */
    follow() {
      catchUp();
      placed = null;
      music.leads = true;
      if (state === "paused") player.play();
    },
    player,
    /** From the top. */
    begin() {
      become("loading");
      music.leads = !still;
      player.seek(0);
      player.play();
    },
    /** What is being heard this very moment, for a song that isn't known yet. */
    live: {
      loudness: (energy: number) => {
        liveEnergy = energy;
      },
      accent: (hit: Hit) => {
        if (music.on && !song.knows(clock.time)) play(hit);
      },
    },
    close() {
      gsap.ticker.remove(tick);
      patience?.kill();
      watch.kill();
      ScrollTrigger.removeEventListener("refresh", onRefresh);
      document.removeEventListener("visibilitychange", onVisibility);
      hands.forEach((type) => window.removeEventListener(type, takeOver));
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      Object.assign(music, { on: false, leads: false, energy: 0, beat: 0 });
      makeRoom(0);
      player.destroy();
      impact.destroy();
      if (store().ownTheme) store().returnTheme();
    },
  };
}

/** Raise the pen above the video, or let it back down. */
function makeRoom(lift: 0 | 1) {
  if (music.lift === lift) return;
  gsap.to(music, {
    lift,
    duration: 0.8,
    ease: "power2.inOut",
    onUpdate: () => line.forEach(({ guide }) => guide?.redraw?.()),
    onComplete: refreshSoon,
  });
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
