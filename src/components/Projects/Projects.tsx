import { useMemo, useRef } from "react";
import GitHubIcon from "@mui/icons-material/GitHub";
import LaunchIcon from "@mui/icons-material/Launch";
import {
  SiTypescript,
  SiNextdotjs,
  SiTailwindcss,
  SiStorybook,
  SiJest,
  SiReact,
  SiExpress,
  SiPrisma,
  SiMongodb,
  SiShadcnui,
  SiReactrouter,
  SiZod,
  SiReacthookform,
  SiVuedotjs,
  SiNodedotjs,
} from "react-icons/si";
import usePortfolioStore from "../../store/usePortfolioStore";
import { TRANS } from "../../constants/translations";
import SectionTitle from "../SectionTitle/SectionTitle";
import { DRAWINGS, GROUND, type DrawingName } from "./drawings";
import { gsap, ScrollTrigger, REFRESH_ORDER } from "../../motion/gsap";
import { Thread, through } from "../../motion/thread";
import { followScroll } from "../../motion/followScroll";
import { music, onHit } from "../../motion/pulse";
import { settleOn } from "../../motion/scroll";
import { useScene } from "../../motion/useScene";

const order = REFRESH_ORDER.projects;

/** Viewport height at which Skills hands the line over. */
const ENTER = 0.8;
/** Vertical scroll spent per pixel of sideways travel. */
const GEARING = 0.85;
/** Scroll left at the end, in viewport heights, for the line to leave. */
const EXIT = 0.4;

const Projects = () => {
  const language = usePortfolioStore((state) => state.language);
  const t = TRANS[language];

  // Memoize projects data to prevent unnecessary re-renders while accessing translations
  const projects = useMemo(
    () => [
      {
        name: "Healing",
        drawing: "healing" as DrawingName,
        description: t.projects.projectsList.Healing.description,
        techStack: [
          { name: "Next.js", icon: <SiNextdotjs /> },
          { name: "TypeScript", icon: <SiTypescript /> },
          { name: "TailwindCSS", icon: <SiTailwindcss /> },
          { name: "Storybook", icon: <SiStorybook /> },
          { name: "Jest", icon: <SiJest /> },
        ],
        github: "https://github.com/MohammedALjaberi/iDev",
        live: "https://idev-sigma.vercel.app/",
      },
      {
        name: "Weather App",
        drawing: "weather" as DrawingName,
        description: t.projects.projectsList.KSAWeather.description,
        techStack: [
          { name: "Vue.js", icon: <SiVuedotjs /> },
          { name: "TypeScript", icon: <SiTypescript /> },
          { name: "TailwindCSS", icon: <SiTailwindcss /> },
        ],
        github: "https://github.com/MohammedALjaberi/weatherapp",
        live: "https://ksaweatherapp.vercel.app",
      },
      {
        name: "Task Management",
        drawing: "tasks" as DrawingName,
        description: t.projects.projectsList.TaskManagement.description,
        techStack: [
          { name: "React", icon: <SiReact /> },
          { name: "TailwindCSS", icon: <SiTailwindcss /> },
          { name: "shadcn/ui", icon: <SiShadcnui /> },
          { name: "Zustand", icon: null }, // no icon
          { name: "React Router", icon: <SiReactrouter /> },
          { name: "Zod", icon: <SiZod /> },
          { name: "React Hook Form", icon: <SiReacthookform /> },
          { name: "Express.js", icon: <SiExpress /> },
          { name: "Prisma", icon: <SiPrisma /> },
          { name: "MongoDB", icon: <SiMongodb /> },
        ],
        github: "https://github.com/MohammedALjaberi/batodo-app",
        live: "https://todo-app-lilac-theta.vercel.app/",
      },
      {
        name: "treeshake-check",
        drawing: "treeshake" as DrawingName,
        description: t.projects.projectsList.TreeShakeCheck.description,
        techStack: [
          { name: "TypeScript", icon: <SiTypescript /> },
          { name: "Node.js", icon: <SiNodedotjs /> },
        ],
        github: "https://github.com/MohammedALjaberi/treeshake-check",
        live: "https://www.npmjs.com/package/treeshake-check",
      },
      {
        name: "Recipe Finder",
        drawing: "recipe" as DrawingName,
        description:
          "Search and discover recipes from around the world. Save favorites and get detailed cooking instructions.",
        techStack: [
          { name: "React", icon: null },
          { name: "API Integration", icon: null },
          { name: "Responsive Design", icon: null },
        ],
        github: "https://github.com/mohdja",
        live: "#",
      },
    ],
    [t],
  );

  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<SVGSVGElement>(null);
  const shakeRef = useRef<SVGGElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useScene(
    sectionRef,
    ({ root, wide, still, one, all }) => {
      const track = trackRef.current!;
      const svg = threadRef.current!;
      const title = one(".projects-title");
      const sideways = wide && !still;
      const listening = new AbortController();
      const { signal } = listening;

      const cards = all(".project-card").map((el, i) => ({
        el,
        stage: el.querySelector<HTMLElement>(".stage")!,
        drawing: DRAWINGS[projects[i].drawing],
        frame: { x: 0, y: 0, scale: 1 },
        show: gsap.timeline({ paused: true }),
        copy: gsap.timeline({ paused: true }),
        dance: null as gsap.core.Animation | null,
        shown: false,
        met: false,
      }));

      const thread = new Thread({
        // The line lives on the track, so it travels with the cards.
        root: track,
        svg,
        layers: { shake: shakeRef.current! },
        glow: glowRef.current,
        route: (pen, { W, H, box }) => {
          const vw = window.innerWidth;
          const heading = box(title);
          if (sideways) {
            pen
              .start(vw * 0.08, 0, 90)
              .to(heading.x - 34, heading.cy - 20, 92, 0.4)
              .to(heading.x + 40, heading.bottom + 20, 4, 0.5)
              .to(heading.end, heading.bottom + 14, -3, 0.35);
          } else {
            pen.start(wide ? vw * 0.08 : 13, 0, 90);
          }

          cards.forEach((card, i) => {
            const s = box(card.stage);
            const c = box(card.el);
            card.frame = { x: s.x, y: s.y, scale: s.w / 400 };
            const ground = s.y + GROUND * card.frame.scale;
            const margin = wide ? c.x - 26 : 13;

            // Stacked cards: stay in the margin until level with the drawing's ground.
            if (!sideways) pen.to(margin, ground - 84, 90, 0.4);
            pen.to(s.x, ground, 0, 0.5).mark(`in${i}`).press(0.68);
            pen.within(card.frame, card.drawing.draw);
            pen.mark(`out${i}`).press(1);

            const isLast = i === cards.length - 1;
            if (wide) {
              // Duck out through the bottom of the picture, clear of the text.
              pen.to(s.end + 26, c.bottom - 16, 84, 0.5);
              if (sideways && !isLast) {
                pen.to(s.end + 100, c.bottom + 36, 3, 0.55).to(c.end - 30, c.bottom + 34, -4, 0.35);
              } else {
                pen.to(s.cx, c.bottom + 40, 180, 0.62);
                if (isLast) pen.to(W - vw + vw * 0.08, H, 90, 0.5);
                else pen.to(margin, c.bottom + 110, 90, 0.5);
              }
            } else {
              // Down the margin and across the gap to the next card.
              pen.to(W - 11, ground + 70, 90, 0.5).to(W - 11, c.bottom - 8, 90, 0.3);
              pen.to(c.cx, c.bottom + 30, 180, 0.5);
              if (isLast) pen.to(13, H, 90, 0.5);
              else pen.to(margin, c.bottom + 92, 90, 0.5);
            }
          });
        },
      });

      // Props that come to life once the line has finished a drawing.
      const mirror = getComputedStyle(track).direction === "rtl";
      const props = (card: (typeof cards)[number]) => ({
        one: (selector: string) => [...card.el.querySelectorAll(selector), ...svg.querySelectorAll(selector)],
        at: (x: number, y: number) => {
          const px = card.frame.x + x * card.frame.scale;
          return `${mirror ? track.offsetWidth - px : px} ${card.frame.y + y * card.frame.scale}`;
        },
      });
      cards.forEach((card) => {
        const { one, at } = props(card);
        card.drawing.perform(card.show, one, at);
      });

      if (still) {
        return thread.live(() => {
          thread.draw(thread.length);
          cards.forEach((card) => card.show.progress(1));
        });
      }

      cards.forEach((card) => {
        card.copy.from(card.el.querySelectorAll(".project-copy > *"), {
          opacity: 0,
          y: 26,
          duration: 0.7,
          stagger: 0.07,
          ease: "power3.out",
        });
        // Hovering a finished picture plays it again.
        const replay = () => card.shown && !card.show.isActive() && card.show.restart();
        card.stage.parentElement!.addEventListener("pointerenter", replay, { signal });
      });

      // Finished pictures dance to music, each in its own way.
      const stopDancing = onHit(({ power }) => {
        if (power < 0.3) return;
        for (const card of cards) {
          if (!card.shown || card.show.isActive()) continue;
          const { left, right, top, bottom } = card.stage.getBoundingClientRect();
          if (right < 0 || left > window.innerWidth || bottom < 0 || top > window.innerHeight) continue;
          const { one, at } = props(card);
          card.dance?.progress(1);
          card.dance = card.drawing.dance(one, power, at);
        }
      });
      signal.addEventListener("abort", stopDancing);

      const react = (settled: boolean) => {
        cards.forEach((card, i) => {
          const start = thread.marks[`in${i}`];
          const end = thread.marks[`out${i}`];
          if (!card.met && thread.drawn > start - 160) {
            card.met = true;
            card.copy.play();
            if (settled) card.copy.progress(1);
          } else if (card.met && music.leads && !thread.drawn) {
            // Rewound to the start of the show: it will be met again.
            card.met = false;
            card.copy.pause(0);
          }
          if (!card.shown && thread.drawn >= end - 2) {
            card.shown = true;
            card.show.timeScale(1).play();
            if (settled) card.show.progress(1);
          } else if (card.shown && thread.drawn < start + (end - start) * 0.8) {
            card.shown = false;
            card.dance?.progress(1);
            card.show.timeScale(2.5).reverse();
          }
        });
      };

      if (!sideways) {
        const stopFollowing = followScroll(thread, {
          root,
          order,
          enter: ENTER,
          exit: 0.85,
          hold: 0.6,
          onDraw: react,
        });
        return () => {
          listening.abort();
          stopFollowing();
        };
      }

      // --- Desktop: pin the section and walk sideways along the track. ---
      const dir = mirror ? 1 : -1;
      const setX = gsap.quickSetter(track, "x", "px") as (x: number) => void;
      const distance = () => track.offsetWidth - window.innerWidth;
      const pinned = () => distance() * GEARING + window.innerHeight * EXIT;
      let lengthAt: (progress: number) => number = () => 0;
      /** Scroll positions where each card sits in the middle of the screen. */
      let rests: number[] = [];

      const scrolled = (progress: number, { start, end }: ScrollTrigger) =>
        progress * (end - start) - window.innerHeight * ENTER;
      const render = (self: ScrollTrigger, settled: boolean) => {
        const y = scrolled(self.progress, self);
        setX(dir * gsap.utils.clamp(0, distance(), y / GEARING));
        thread.draw(lengthAt(y));
        react(settled);
      };

      const pin = ScrollTrigger.create({
        trigger: root,
        start: "top top",
        end: () => `+=${pinned()}`,
        pin: true,
        refreshPriority: order,
      });
      const trigger = ScrollTrigger.create({
        trigger: root,
        start: `top ${ENTER * 100}%`,
        end: () => `+=${window.innerHeight * ENTER + pinned()}`,
        refreshPriority: order,
        onUpdate: (self) => render(self, false),
      });

      thread.guide = { trigger, lengthAt: (progress) => lengthAt(scrolled(progress, trigger)) };
      const stopThread = thread.live(() => {
        const vw = window.innerWidth;
        const centred = cards.map(
          ({ el }) => readingX(el, track, mirror) + el.offsetWidth / 2 - vw / 2,
        );
        // Each drawing is drawn while its card travels from the edge to the
        // middle, and is finished just before the card comes to rest.
        const stops: [number, number][] = [
          [-window.innerHeight * ENTER, 0],
          [0, thread.marks.in0],
        ];
        cards.forEach((card, i) => {
          if (i > 0) stops.push([(card.frame.x - vw * 0.8) * GEARING, thread.marks[`in${i}`]]);
          stops.push([(centred[i] - vw * 0.035) * GEARING, thread.marks[`out${i}`]]);
        });
        stops.push([pinned(), thread.length]);
        lengthAt = through(stops);
        rests = centred.map((x) => Math.round(pin.start + x * GEARING));
        render(trigger, true);
      });
      const stopSettling = settleOn(pin, () => rests, window.innerWidth * 0.2);

      // Tabbing to a link in a card that is off to the side walks over to it.
      cards.forEach(({ el }, i) => {
        const bringIn = (event: FocusEvent) => {
          if ((event.target as Element).matches(":focus-visible")) window.scrollTo(0, rests[i]);
        };
        el.addEventListener("focusin", bringIn, { signal });
      });

      return () => {
        listening.abort();
        stopSettling();
        stopThread();
        gsap.set(track, { clearProps: "transform" });
      };
    },
    [language],
  );

  return (
    <section
      id="projects"
      ref={sectionRef}
      className="relative lg:motion-safe:h-svh lg:motion-safe:overflow-x-clip"
    >
      <div
        ref={trackRef}
        data-own-focus
        className="relative flex flex-col gap-28 px-6 pb-28 pt-16 max-lg:ps-10 md:pt-24 lg:items-center lg:motion-safe:h-svh lg:motion-safe:py-0 lg:motion-safe:w-max lg:motion-safe:flex-row lg:motion-safe:gap-[12vw] lg:motion-safe:px-0 lg:motion-safe:pe-[calc((100vw-min(1040px,84vw))/2)]"
      >
        <div ref={glowRef} className="thread-glow" />

        <div className="lg:motion-safe:w-[52vw] lg:motion-safe:ps-[14vw]">
          <SectionTitle
            text={t.projects.title}
            order={order}
            className="projects-title w-fit max-lg:mx-auto max-lg:text-center lg:motion-safe:max-w-[5.4em]"
          />
        </div>

        {projects.map((project, index) => (
          <article
            key={project.name}
            className="project-card relative grid w-full max-w-[1040px] gap-6 rounded-3xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] p-4 md:p-6 lg:h-[clamp(420px,56vh,500px)] lg:w-[min(1040px,84vw)] lg:shrink-0 lg:grid-cols-2 lg:gap-8 lg:p-7"
          >
            {/* Visual Side */}
            <div className="stage-frame flex items-center justify-center overflow-hidden rounded-2xl py-5 lg:py-0">
              <div className="stage aspect-[4/3] w-[92%] max-w-[min(440px,80vh)]">
                <svg
                  viewBox="0 0 400 300"
                  aria-hidden="true"
                  className={`h-full w-full overflow-visible rtl:-scale-x-100 ${
                    DRAWINGS[project.drawing].above ? "relative z-30" : ""
                  }`}
                >
                  {DRAWINGS[project.drawing].props}
                </svg>
              </div>
            </div>

            {/* Content Side */}
            <div className="project-copy flex flex-col justify-center max-lg:px-1 max-lg:pb-2">
              <span
                dir="ltr"
                className="mb-3 self-start text-sm font-medium tabular-nums text-[var(--color-text-secondary)]"
              >
                {String(index + 1).padStart(2, "0")} / {String(projects.length).padStart(2, "0")}
              </span>

              <h3 className="mb-3 text-3xl font-bold tracking-[-0.02em] lg:text-[2.6rem] lg:leading-tight">
                {project.name}
              </h3>
              <p className="mb-5 text-sm leading-relaxed text-[var(--color-text-secondary)] lg:text-base">
                {project.description}
              </p>

              <div className="mb-6 flex flex-wrap gap-2">
                {project.techStack.map((tech) => (
                  <span
                    key={tech.name}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-2 py-1 text-xs lg:text-sm"
                  >
                    {tech.icon && <span className="text-base">{tech.icon}</span>}
                    <span>{tech.name}</span>
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                <a
                  href={project.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 rounded-xl bg-[var(--color-text-primary)] px-5 py-2.5 text-sm font-bold text-[var(--color-bg-primary)] transition-colors duration-200 hover:bg-[var(--color-thread)] hover:text-black"
                >
                  <GitHubIcon sx={{ fontSize: 18 }} /> {t.projects.repo}
                </a>
                <a
                  href={project.live}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] px-5 py-2.5 text-sm font-bold transition-colors duration-200 hover:border-[var(--color-thread)]"
                >
                  <LaunchIcon sx={{ fontSize: 18 }} /> {t.projects.view}
                </a>
              </div>
            </div>
          </article>
        ))}

        <svg ref={threadRef} className="thread z-20" aria-hidden="true">
          <g ref={shakeRef} className="shake" />
        </svg>
      </div>
    </section>
  );
};

/** Distance from the start of the track, in reading direction. */
function readingX(el: HTMLElement, track: HTMLElement, mirror: boolean) {
  return mirror ? track.offsetWidth - el.offsetLeft - el.offsetWidth : el.offsetLeft;
}

export default Projects;
