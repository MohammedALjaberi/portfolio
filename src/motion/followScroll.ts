import { gsap, ScrollTrigger } from "./gsap";
import { music } from "./pulse";
import type { Thread } from "./thread";

/** How much higher the pen writes while a video is playing below it. */
const LIFT = 0.14;
/** On screens lower than this the pen has to write faster to stay in the picture. */
const LOW = 640;

interface FollowOptions {
  root: HTMLElement;
  /** The section's REFRESH_ORDER value. */
  order: number;
  /** Viewport height (0 top, 1 bottom) where the line enters this section. */
  enter: number;
  /** …and where it leaves for the next one. */
  exit: number;
  /** Where the tip stays in between. */
  hold?: number;
  /** Finish at this element instead of the bottom of the section. */
  until?: HTMLElement;
  /**
   * `settled` is true when the layout changed rather than the scroll position:
   * nothing is happening in front of the reader, so skip the entrances.
   */
  onDraw?: (settled: boolean) => void;
}

/**
 * Draw an unpinned stretch of the line with scroll, keeping its tip at a steady
 * reading height so the eye always knows where to look. Returns a cleanup.
 */
export function followScroll(thread: Thread, options: FollowOptions) {
  const { root, order, enter, exit, hold = 0.64, until, onDraw } = options;
  const { interpolate } = gsap.utils;
  const settle = gsap.parseEase("sine.inOut");
  let reach: (height: number) => number = () => 0;
  let leave = exit;

  const trigger = ScrollTrigger.create({
    trigger: root,
    start: `top ${enter * 100}%`,
    endTrigger: until ?? root,
    // Near the end of the page there may not be enough scroll left to get there.
    end: until ? () => `clamp(center ${(exit - LIFT * music.lift) * 100}%)` : `bottom ${exit * 100}%`,
    refreshPriority: order,
    onUpdate: (self) => render(self, false),
  });

  // Takes the trigger as an argument: when a scene is set up on a page that is
  // already scrolled, ScrollTrigger calls this before `create` has returned.
  function lengthAt(p: number, { start, end }: ScrollTrigger) {
    const vh = window.innerHeight;
    // It settles within a screenful of scrolling, or sooner in a short section.
    const share = Math.min(0.3, vh / (end - start));
    const arriving = interpolate(enter, hold - LIFT * music.lift, settle(Math.min(1, p / share)));
    const height = interpolate(arriving, leave, settle(Math.max(0, (p - 1) / share + 1)));
    return reach(height * vh - (enter * vh - p * (end - start)));
  }
  function render(self: ScrollTrigger, settled: boolean) {
    thread.draw(lengthAt(self.progress, self));
    onDraw?.(settled);
  }

  thread.guide = {
    trigger,
    lengthAt: (progress) => lengthAt(progress, trigger),
    redraw: () => render(trigger, false),
  };
  return thread.live(() => {
    const vh = window.innerHeight;
    reach = thread.follow(0.2 * Math.min(1, vh / LOW), 0.26 * vh);
    // Where the end of the line really is on screen when the trigger ends.
    leave = enter + (thread.pointAt(thread.length).y - (trigger.end - trigger.start)) / vh;
    render(trigger, true);
  });
}
