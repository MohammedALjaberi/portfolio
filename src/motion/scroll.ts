import { gsap, ScrollSmoother, ScrollTrigger } from "./gsap";
import { music } from "./pulse";

export const prefersStill = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let pending: gsap.core.Tween | undefined;

/**
 * Re-measure every trigger once the current batch of layout changes settles. Not
 * in the middle of somebody's scroll; but the music never stops scrolling.
 */
export function refreshSoon() {
  pending?.kill();
  pending = gsap.delayedCall(0.06, () => ScrollTrigger.refresh(!music.leads));
}

// Asking for window.scrollY in the middle of a frame forces a layout. During the
// scroll event it is free, so that is when it is read.
let nativeScroll = window.scrollY;
window.addEventListener("scroll", () => (nativeScroll = window.scrollY), { passive: true });

/** Current scroll position, wherever it is managed. Cheap enough for every frame. */
export const scrollPosition = () => ScrollSmoother.get()?.scrollTop() ?? nativeScroll;

/**
 * If scrolling stops within `reach` px of one of `rests`, come to rest exactly
 * there. The smoother is still easing towards the native scroll position at that
 * point, so moving its target is enough: it feels like a magnet, not a hijack.
 * (ScrollTrigger's own `snap` breaks once a smoother has been recreated, which
 * StrictMode does on every load.) Returns a cleanup.
 */
export function settleOn(trigger: ScrollTrigger, rests: () => number[], reach: number) {
  const settle = () => {
    if (!trigger.isActive || music.leads) return;
    const rest = gsap.utils.snap(rests(), window.scrollY);
    const gap = Math.abs(rest - window.scrollY);
    if (gap > 1 && gap < reach) window.scrollTo(0, rest);
  };
  ScrollTrigger.addEventListener("scrollEnd", settle);
  return () => ScrollTrigger.removeEventListener("scrollEnd", settle);
}

/** Where a section starts and how much scroll it takes up, pinned time included. */
function extent(section: HTMLElement) {
  const box = section.closest<HTMLElement>(".pin-spacer") ?? section;
  let top = 0;
  for (let el: Element | null = box; el instanceof HTMLElement && el.id !== "smooth-content"; el = el.offsetParent) {
    top += el.offsetTop;
  }
  return { top, height: box.offsetHeight };
}

/** Every section on the page with its place in the scroll, top to bottom. */
export const sectionExtents = () =>
  [...document.querySelectorAll<HTMLElement>("main section[id]")].map((section) => ({
    section,
    ...extent(section),
  }));

/** Height of the floating navbar, plus some air. */
export const NAVBAR = 112;

/**
 * Scroll to a section. Any wheel, touch or key press hands control straight
 * back. A pinned scene can ask to be entered part-way, once there is something
 * to see, with `data-arrive` (0 = the moment it pins, 1 = the moment it lets go).
 */
export function scrollToSection(hash: string, onArrive?: () => void) {
  const el = document.querySelector<HTMLElement>(hash);
  if (!el) return;
  music.leads = false;

  const { top, height } = extent(el);
  const held = height - el.offsetHeight;
  // Unpinned sections stop early enough for their content to clear the navbar.
  const padding = parseFloat(getComputedStyle(el).paddingTop) || 64;
  const y = Math.max(0, held > 0 ? top + held * Number(el.dataset.arrive ?? 0) : top + padding - NAVBAR);

  const smoother = ScrollSmoother.get();
  if (!smoother) {
    window.scrollTo({ top: y, behavior: prefersStill() ? "auto" : "smooth" });
    gsap.delayedCall(1, () => onArrive?.());
    return;
  }

  const distance = Math.abs(y - smoother.scrollTop());
  const yields = ["wheel", "touchstart", "keydown"] as const;
  const release = () => {
    yields.forEach((type) => window.removeEventListener(type, cancel));
    onArrive?.();
  };
  const tween = gsap.to(smoother, {
    scrollTop: y,
    duration: gsap.utils.clamp(0.7, 2.2, distance / 3200),
    ease: "power2.inOut",
    overwrite: true,
    onComplete: release,
    onInterrupt: release,
  });
  const cancel = () => tween.kill();
  yields.forEach((type) => window.addEventListener(type, cancel, { passive: true }));
}

/**
 * Run an update that changes the layout without losing the reader's place. The
 * new layout is measured right after, so wrap React updates in flushSync.
 */
export function keepPlace(update: () => void) {
  const eye = window.innerHeight * 0.4;
  const from = scrollPosition();
  const y = from + eye;
  const here = sectionExtents().filter(({ top }) => top <= y).pop();
  const progress = here ? (y - here.top) / here.height : 0;

  update();
  pending?.kill();
  ScrollTrigger.refresh();

  if (here && from >= 1) {
    const { top, height } = extent(here.section);
    const target = top + progress * height - eye;
    const smoother = ScrollSmoother.get();
    if (smoother) smoother.scrollTop(target);
    else window.scrollTo(0, target);
  }

  // Entrances the reader has already seen don't play twice.
  for (const { animation, vars, progress } of ScrollTrigger.getAll()) {
    if (animation && !vars.scrub && progress > 0) animation.progress(1);
  }
}
