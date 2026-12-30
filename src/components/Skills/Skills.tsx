/**
 * Skills Section Component
 * The stack is strung on the thread like beads; the cards below say what each
 * part of it is for.
 */

import { useRef } from "react";
import LanguageIcon from "@mui/icons-material/Language";
import BoltIcon from "@mui/icons-material/Bolt";
import CodeIcon from "@mui/icons-material/Code";
import GitHubIcon from "@mui/icons-material/GitHub";
import ApiIcon from "@mui/icons-material/Api";
import StorageIcon from "@mui/icons-material/Storage";
import usePortfolioStore from "../../store/usePortfolioStore";
import { TRANS } from "../../constants/translations";
import SectionTitle from "../SectionTitle/SectionTitle";
import { TECHNOLOGIES } from "./technologies";
import { gsap, ScrollTrigger, REFRESH_ORDER } from "../../motion/gsap";
import { Thread } from "../../motion/thread";
import { followScroll } from "../../motion/followScroll";
import { useScene } from "../../motion/useScene";

const order = REFRESH_ORDER.skills;

// Skills data with Material Icons
const SKILLS = [
  {
    icon: <LanguageIcon sx={{ fontSize: 28 }} />,
    name: "HTML & CSS",
    description:
      "Semantic HTML5, CSS3, Flexbox, Grid, responsive design, and modern CSS features",
    tags: ["HTML5", "CSS3", "Flexbox", "Grid"],
  },
  {
    icon: <BoltIcon sx={{ fontSize: 28 }} />,
    name: "JavaScript",
    description:
      "ES6+ features, DOM manipulation, async programming, and modern JavaScript patterns",
    tags: ["ES6+", "Async/Await", "DOM APIs"],
  },
  {
    icon: <CodeIcon sx={{ fontSize: 28 }} />,
    name: "React",
    description:
      "Component-based architecture, hooks, state management, and building interactive UIs",
    tags: ["Hooks", "Components", "TypeScript"],
  },
  {
    icon: <GitHubIcon sx={{ fontSize: 28 }} />,
    name: "Git & GitHub",
    description:
      "Version control, branching strategies, pull requests, and collaborative workflows",
    tags: ["Git", "GitHub", "Version Control"],
  },
  {
    icon: <ApiIcon sx={{ fontSize: 28 }} />,
    name: "API Integration",
    description:
      "RESTful APIs, React Query, handling responses, and integrating third-party services",
    tags: ["React Query", "REST", "Axios"],
  },
  {
    icon: <StorageIcon sx={{ fontSize: 28 }} />,
    name: "State Management",
    description:
      "Managing application state with Zustand, Context API, and other solutions",
    tags: ["Zustand", "Context API", "Redux"],
  },
];

const Skills = () => {
  const language = usePortfolioStore((state) => state.language);
  const t = TRANS[language];

  const sectionRef = useRef<HTMLElement>(null);
  const threadRef = useRef<SVGSVGElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useScene(
    sectionRef,
    ({ root, wide, still, one, all }) => {
      const strand = one(".strand");
      const cards = one(".skill-cards");
      const beads = all(".bead").map((el, i) => ({
        el,
        core: el.firstElementChild as HTMLElement,
        rest: 0,
        threaded: false,
        // Beads aren't identical, so they don't slide in lockstep.
        give: 0.7 + ((i * 37) % 10) / 16,
      }));

      const thread = new Thread({
        root,
        svg: threadRef.current!,
        glow: glowRef.current,
        route: (pen, { W, H, box }) => {
          const s = box(strand);
          const g = box(cards);
          const rows = wide ? 3 : 6;
          const rowHeight = s.h / rows;
          const near = s.x + (wide ? s.w * 0.05 : 34);
          const far = s.end - (wide ? s.w * 0.05 : 34);
          const sway = rowHeight * (wide ? 0.13 : 0.1);
          const edge = wide ? W * 0.1 : 13;

          pen.start(edge, 0, 90);
          for (let row = 0; row < rows; row++) {
            const forward = row % 2 === 0;
            const [a, b] = forward ? [near, far] : [far, near];
            const y = s.y + rowHeight * (row + 0.5);
            const facing = (deg: number) => (forward ? deg : 180 - deg);
            pen.to(a, y - rowHeight * 0.2, facing(row ? 48 : 62), 0.5);
            if (row === 0) pen.mark("first");
            pen
              .to(a + (b - a) * 0.3, y + sway, facing(-5), 0.42)
              .to(a + (b - a) * 0.68, y - sway, facing(6), 0.42)
              .to(b, y + rowHeight * 0.2, facing(48), 0.42);
          }
          pen.mark("last");

          // On past the cards: seen blurred through their glass on desktop,
          // tucked into the margin on small screens.
          if (wide) {
            pen
              .to(W * 0.5, g.y + g.h * 0.3, 168, 0.5)
              .to(g.x + g.w * 0.2, g.y + g.h * 0.74, 120, 0.4)
              .to(W * 0.08, H, 90, 0.5);
          } else {
            pen.to(13, g.y + 60, 90, 0.4).to(13, H, 90, 0.3);
          }
        },
        onLayout: (th) => {
          const { first, last } = th.marks;
          beads.forEach((bead, i) => {
            bead.rest = first + ((last - first) * (i + 0.5)) / beads.length;
            th.marks[`bead${i}`] = bead.rest;
          });
        },
      });

      let slide = 0;
      const place = () => {
        for (const bead of beads) {
          const shift = slide * bead.give;
          const { x, y } = thread.pointAt(bead.rest + shift);
          // They ride on whatever is running through the line.
          const wave = thread.swayAt(bead.rest + shift);
          const at = `translate3d(${(x + wave.x).toFixed(1)}px, ${(y + wave.y).toFixed(1)}px, 0)`;
          bead.el.style.transform = `${at} rotate(${(shift * 0.4).toFixed(1)}deg) scale(${(1 + 0.32 * wave.swell).toFixed(3)})`;
        }
      };

      if (still) {
        return thread.live(() => {
          thread.draw(thread.length);
          place();
        });
      }

      gsap.set(
        beads.map((bead) => bead.core),
        { scale: 0 },
      );
      const stopThread = followScroll(thread, {
        root,
        order,
        enter: wide ? 1 : 0.8,
        exit: 0.8,
        onDraw: (settled) => {
          for (const bead of beads) {
            const reached = thread.drawn >= bead.rest;
            if (reached === bead.threaded) continue;
            bead.threaded = reached;
            gsap.to(bead.core, {
              scale: reached ? 1 : 0,
              duration: settled ? 0 : reached ? 0.7 : 0.25,
              ease: reached ? "elastic.out(1, 0.55)" : "power2.in",
              overwrite: true,
            });
          }
        },
      });

      // Scroll speed pushes the beads along the thread; a spring brings them home.
      let speed = 0;
      const sway = (_time: number, delta: number) => {
        const dt = Math.min(delta, 32) / 1000;
        const push = gsap.utils.clamp(-85, 85, inView.getVelocity() * 0.028);
        speed += ((push - slide) * 90 - speed * 11) * dt;
        slide += speed * dt;
        place();
      };
      const inView = ScrollTrigger.create({
        trigger: strand,
        start: "top bottom",
        end: "bottom top",
        refreshPriority: order,
        onToggle: (self) => (self.isActive ? gsap.ticker.add(sway) : gsap.ticker.remove(sway)),
        onRefresh: place,
      });

      // Cards are dealt onto the table.
      all(".skill-card").forEach((card, i) => {
        gsap.from(card, {
          y: 90,
          rotation: [-5, 3, 6][i % 3],
          opacity: 0,
          duration: 0.9,
          delay: wide ? (i % 3) * 0.09 : 0,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: { trigger: card, start: "top 92%", refreshPriority: order },
        });
      });

      return () => {
        gsap.ticker.remove(sway);
        stopThread();
      };
    },
    [language],
  );

  return (
    <section id="skills" ref={sectionRef} className="relative py-16 md:py-24">
      <div ref={glowRef} className="thread-glow" />
      <svg ref={threadRef} className="thread" aria-hidden="true" />

      <div className="relative z-10 mx-auto max-w-[1200px] px-6 max-lg:ps-10">
        <SectionTitle text={t.skills.title} order={order} className="text-center" />
      </div>

      {/* Technologies, threaded. The strand only reserves the space; the beads are
          positioned along the line. */}
      <div className="strand relative mx-auto h-[640px] w-full max-w-[1240px] lg:h-[clamp(500px,72vh,640px)]" />
      <ul className="contents" aria-label={t.skills.description}>
        {TECHNOLOGIES.map((tech) => (
          <li
            key={tech.name}
            className="bead group absolute left-0 top-0 z-10 list-none hover:z-20"
            style={{ color: tech.color ?? "var(--color-text-primary)" }}
          >
            <span className="bead-core">
              <span className="text-[22px] transition-transform duration-300 group-hover:scale-115 lg:text-[30px]">
                {tech.icon}
              </span>
              <span className="bead-label">{tech.name}</span>
            </span>
          </li>
        ))}
      </ul>

      {/* Skills Grid */}
      <div className="relative z-10 mx-auto max-w-[1200px] px-6 max-lg:ps-10">
        <div className="skill-cards mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {SKILLS.map((skill) => (
            <div key={skill.name} className="skill-card">
              <div className="glass group relative h-full overflow-hidden rounded-2xl p-6 transition-[translate,border-color,box-shadow] duration-300 hover:-translate-y-1 hover:border-[var(--color-thread)] hover:shadow-xl">
                <div className="absolute inset-x-0 top-0 h-[3px] origin-left scale-x-0 bg-[var(--color-thread)] transition-transform duration-500 ease-out group-hover:scale-x-100 rtl:origin-right" />

                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] transition-colors duration-300 group-hover:bg-[var(--color-thread)] group-hover:text-black">
                  {skill.icon}
                </div>
                <h3 className="mb-2 text-xl font-semibold">{skill.name}</h3>
                <p className="mb-4 text-sm leading-relaxed text-[var(--color-text-secondary)]">{skill.description}</p>
                <div className="flex flex-wrap gap-2">
                  {skill.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-3 py-1 text-xs text-[var(--color-text-secondary)]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Skills;
