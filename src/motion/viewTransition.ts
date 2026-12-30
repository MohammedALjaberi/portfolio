import { prefersStill } from "./scroll";

let latest: ViewTransition | undefined;

/**
 * Replace the whole page in one gesture. The shapes come from the thread: the
 * theme opens like a nuqta (the diamond dot) from the button that was pressed or
 * the tip of the pen, and the language is written across the page by a slanted
 * nib, in the reading direction of the new language. `from` is what it starts at.
 * Browsers without view transitions, and visitors who prefer less motion, get
 * the change immediately. Styles are in index.css.
 *
 * `update` has to leave the DOM finished, so wrap React updates in flushSync.
 */
export function transitionView(kind: "theme" | "language", update: () => void, from: Element | { x: number; y: number }) {
  if (!document.startViewTransition || prefersStill()) return update();

  const root = document.documentElement;
  const { x, y } = from instanceof Element ? middle(from) : from;
  // Far enough for the diamond's edges to clear the furthest corner.
  const reach = Math.max(x, window.innerWidth - x) + Math.max(y, window.innerHeight - y);
  root.style.setProperty("--nuqta-x", `${x}px`);
  root.style.setProperty("--nuqta-y", `${y}px`);
  root.style.setProperty("--nuqta-reach", `${reach}px`);
  root.dataset.transition = kind;

  const transition = (latest = document.startViewTransition(update));
  // Unless the next one has begun already.
  transition.finished.finally(() => transition === latest && delete root.dataset.transition);
}

function middle(el: Element) {
  const box = el.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}
