import { useLayoutEffect, type DependencyList, type RefObject } from "react";
import { gsap } from "./gsap";
import { refreshSoon } from "./scroll";

export interface Scene {
  root: HTMLElement;
  /** Desktop layout: there is room for pinned scenes. */
  wide: boolean;
  /** The visitor asked for reduced motion: show the finished picture. */
  still: boolean;
  one: <T extends Element = HTMLElement>(selector: string) => T;
  all: <T extends Element = HTMLElement>(selector: string) => T[];
}

/**
 * Set up a section's motion. `build` runs again whenever the layout or the
 * motion preference changes; everything GSAP created inside it is reverted
 * first. Return a cleanup for anything GSAP doesn't know about.
 */
export function useScene(
  ref: RefObject<HTMLElement | null>,
  build: (scene: Scene) => void | (() => void),
  deps: DependencyList,
) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const mm = gsap.matchMedia();
    mm.add(
      {
        wide: "(min-width: 1024px)",
        narrow: "(max-width: 1023.98px)",
        still: "(prefers-reduced-motion: reduce)",
      },
      (context) => {
        const { wide, still } = context.conditions as { wide: boolean; still: boolean };
        const cleanup = build({
          root,
          wide,
          still,
          one: (selector) => root.querySelector(selector) as never,
          all: (selector) => [...root.querySelectorAll(selector)] as never,
        });
        refreshSoon();
        return cleanup ?? undefined;
      },
      root,
    );
    return () => mm.revert();
    // The caller owns the dependency list, exactly like useEffect.
  }, deps);
}
