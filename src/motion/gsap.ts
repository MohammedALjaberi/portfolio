/**
 * Single entry point for GSAP. Import from here, never from "gsap" directly,
 * so plugins are registered exactly once and before anything uses them.
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";

gsap.registerPlugin(ScrollTrigger, ScrollSmoother);

// Mobile URL bars resize the viewport constantly; don't re-measure for that.
ScrollTrigger.config({ ignoreMobileResize: true });

/**
 * Sections are lazy-loaded, so their triggers are created in whatever order the
 * chunks arrive. Pins push everything below them down, which means they must be
 * measured top-to-bottom: pass the matching value to every ScrollTrigger.
 */
export const REFRESH_ORDER = {
  hero: 60,
  about: 50,
  skills: 40,
  projects: 30,
  experience: 20,
  contact: 10,
} as const;

export { gsap, ScrollTrigger, ScrollSmoother };
