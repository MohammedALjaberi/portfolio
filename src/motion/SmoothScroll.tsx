import { useLayoutEffect, type ReactNode } from "react";
import { gsap, ScrollSmoother } from "./gsap";
import { NAVBAR, refreshSoon } from "./scroll";

/**
 * Creates the smoother. It is a component, rendered before the page content,
 * because effects run in tree order and the smoother has to exist before any
 * section creates its ScrollTriggers.
 */
function Engine() {
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    // Touch devices already scroll smoothly, and reduced-motion means native.
    mm.add("(prefers-reduced-motion: no-preference) and (pointer: fine)", () => {
      const smoother = ScrollSmoother.create({
        wrapper: "#smooth-wrapper",
        content: "#smooth-content",
        smooth: 1,
        onFocusIn: (self, event) => {
          const target = event.target as Element;
          // Scenes marked with data-own-focus bring focused links into view themselves.
          if (target.closest("[data-own-focus]")) return false;
          // Half under the navbar or half below the fold counts as visible to the
          // smoother, but not to someone tabbing through the page.
          const { top, bottom } = target.getBoundingClientRect();
          const cutOff = top < NAVBAR || bottom > window.innerHeight;
          if (cutOff && target.matches(":focus-visible") && self.content().contains(target)) {
            self.scrollTo(target, true, "center center");
            return false;
          }
        },
      });
      return () => smoother.kill();
    });

    // Text reflows when the webfonts land, which moves every trigger below it.
    document.fonts.ready.then(refreshSoon);
    // The smoother notices when the page changes height; without it, we have to.
    const resized = new ResizeObserver(() => {
      if (!ScrollSmoother.get()) refreshSoon();
    });
    resized.observe(document.querySelector("#smooth-content")!);
    return () => {
      resized.disconnect();
      mm.revert();
    };
  }, []);

  return null;
}

export default function SmoothScroll({ children }: { children: ReactNode }) {
  return (
    <div id="smooth-wrapper">
      <div id="smooth-content">
        <Engine />
        {children}
      </div>
    </div>
  );
}
