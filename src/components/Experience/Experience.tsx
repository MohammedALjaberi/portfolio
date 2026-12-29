import { useRef, type CSSProperties } from "react";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import usePortfolioStore from "../../store/usePortfolioStore";
import { TRANS } from "../../constants/translations";
import SectionTitle from "../SectionTitle/SectionTitle";
import { gsap, ScrollTrigger, REFRESH_ORDER } from "../../motion/gsap";
import { Thread, through } from "../../motion/thread";
import { followScroll } from "../../motion/followScroll";
import { music } from "../../motion/pulse";
import { useScene } from "../../motion/useScene";

const order = REFRESH_ORDER.experience;

/** How long the crossing stays pinned, in viewport heights. */
const PIN = 1.25;
/** Space between the deck and the top of an arch. */
const CROWN = 12;
/** Vertical struts per arch. */
const STRUTS = 9;
/** How far the walker lets the bridge get ahead, as a share of its length. */
const LEAD = 0.14;

interface Job {
  role: string;
  company: string;
  companyNote?: string;
  /** "from - to" */
  duration: string;
  description: string;
  achievements: string[];
  skills: string[];
}

/**
 * Jisr means "bridge", so this section builds one: the line draws an arch per
 * achievement and the memoji hops across, from the year it started to today.
 */
const Experience = () => {
  const language = usePortfolioStore((state) => state.language);
  const t = TRANS[language];
  const jobs = t.experience.items as Job[];

  const sectionRef = useRef<HTMLElement>(null);
  const threadRef = useRef<SVGSVGElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useScene(
    sectionRef,
    ({ root, wide, still, all }) => {
      const rtl = getComputedStyle(root).direction === "rtl";
      const dir = rtl ? -1 : 1;

      const bridges = all(".bridge").map((el, i) => {
        const get = (selector: string) => el.querySelector<HTMLElement>(selector)!;
        const points = [...el.querySelectorAll(".achievement")];
        const lightUp = gsap.timeline({ paused: true, defaults: { ease: "none" } });
        points.forEach((point, k) => {
          lightUp.fromTo(
            point,
            { opacity: 0.12, y: 14 },
            { opacity: 1, y: 0, duration: 0.5 / points.length },
            (k + 0.3) / points.length,
          );
        });
        lightUp.set({}, {}, 1);
        return {
          deck: get(".deck"),
          struts: el.querySelector<SVGSVGElement>(".struts")!,
          arches: get(".arches"),
          from: get(".from"),
          to: get(".to"),
          walker: get(".walker"),
          body: get(".walker img"),
          count: points.length,
          lightUp,
          start: `start${i}`,
          end: `end${i}`,
          path: { from: 0, length: 1 },
          /** Share of the deck that is solid ground: the bank it starts from. */
          bank: 0,
          built: 0,
          x: 0,
          goal: 0,
          energy: 0,
          arrived: false,
        };
      });

      const thread = new Thread({
        root,
        svg: threadRef.current!,
        glow: glowRef.current,
        route: (pen, { W, H, box }) => {
          const vw = window.innerWidth;
          pen.start(wide ? vw * 0.08 : 13, 0, 90);
          bridges.forEach((bridge, i) => {
            const a = box(bridge.arches);
            const bay = a.w / bridge.count;
            pen.to(a.x, a.bottom, i ? 90 : 88, 0.45).mark(bridge.start);
            for (let k = 0; k < bridge.count; k++) {
              const cx = a.x + bay * (k + 0.5);
              pen.trace((u) => arch(u, cx, a.bottom, bay / 2, a.h - CROWN), 44).mark(`arch${i}.${k}`);
            }
            pen.mark(bridge.end);
          });
          if (wide) pen.to(vw * 0.88, H, 90, 0.45);
          else pen.to(W - 11, pen.last()[1] + 80, 90, 0.5).to(W - 11, H, 90, 0.3);
        },
        onLayout: () => {
          for (const bridge of bridges) {
            const { offsetWidth: w, offsetHeight: h } = bridge.arches;
            const bay = w / bridge.count;
            let d = "";
            for (let k = 0; k < bridge.count; k++) {
              for (let s = 1; s < STRUTS; s++) {
                const [x, y] = arch(Math.acos(1 - (2 * s) / STRUTS) / Math.PI, bay * (k + 0.5), h, bay / 2, h - CROWN);
                d += `M${x.toFixed(1)} 0V${y.toFixed(1)}`;
              }
            }
            bridge.struts.firstElementChild!.setAttribute("d", d);
            // The walk goes from beside the first label to beside the last.
            const gap = wide ? 18 : 8;
            const from = bridge.from.offsetWidth + gap;
            bridge.path = {
              from,
              length: w - from - bridge.to.offsetWidth - gap - bridge.walker.offsetWidth,
            };
            bridge.bank = (from + bridge.walker.offsetWidth + gap) / w;
          }
        },
      });

      /** Everything about a bridge follows from how much of it has been drawn. */
      const build = (bridge: (typeof bridges)[number], built: number) => {
        bridge.built = built;
        const hidden = `${((1 - built) * 100).toFixed(2)}%`;
        bridge.struts.style.clipPath = `inset(0 ${rtl ? 0 : hidden} 0 ${rtl ? hidden : 0})`;
        bridge.deck.style.transform = `scaleX(${Math.max(built, bridge.bank).toFixed(4)})`;
        bridge.to.style.opacity = `${0.2 + 0.8 * gsap.utils.clamp(0, 1, (built - 0.8) * 5)}`;
        bridge.lightUp.progress(built);
        bridge.goal = gsap.utils.clamp(0, 1, (built - LEAD) / (1 - LEAD)) * bridge.path.length;
      };

      const stand = (bridge: (typeof bridges)[number]) => {
        // To music it marches: every step lands on a beat, bridge or no bridge.
        const stride = music.on ? music.beat * Math.PI : bridge.x / 20;
        const energy = music.on ? Math.max(0.4 + 0.6 * music.energy, bridge.energy) : bridge.energy;
        const lift = -Math.abs(Math.sin(stride)) * 15 * energy;
        const lean = Math.sin(stride) * 8 * energy;
        bridge.walker.style.transform = `translate3d(${(dir * (bridge.path.from + bridge.x)).toFixed(1)}px, ${lift.toFixed(1)}px, 0) rotate(${lean.toFixed(1)}deg)`;
      };

      if (still) {
        return thread.live(() => {
          thread.draw(thread.length);
          bridges.forEach((bridge) => {
            build(bridge, 1);
            bridge.x = bridge.goal;
            stand(bridge);
          });
        });
      }

      // The memoji follows the bridge at its own pace: it hops while it is
      // moving and always lands when the scrolling stops.
      const walk = (_time: number, delta: number) => {
        const ease = (rate: number) => 1 - Math.exp((-rate * Math.min(delta, 50)) / 1000);
        for (const bridge of bridges) {
          const step = (bridge.goal - bridge.x) * ease(9);
          bridge.x += step;
          bridge.energy += (Math.min(1, Math.abs(step) / 1.6) - bridge.energy) * ease(11);
          stand(bridge);

          const arrived = bridge.built > 0.995 && bridge.path.length - bridge.x < 6;
          if (arrived && !bridge.arrived) cheer(bridge.body);
          bridge.arrived = arrived;
        }
      };
      ScrollTrigger.create({
        trigger: root,
        start: "top bottom",
        end: () => `+=${window.innerHeight * (PIN + 1) + root.offsetHeight}`,
        refreshPriority: order,
        onToggle: (self) => (self.isActive ? gsap.ticker.add(walk) : gsap.ticker.remove(walk)),
      });

      const react = (settled: boolean) => {
        for (const bridge of bridges) {
          const { [bridge.start]: from, [bridge.end]: to } = thread.marks;
          const tip = thread.pointAt(gsap.utils.clamp(from, to, thread.drawn)).x;
          const [a, b] = [thread.pointAt(from).x, thread.pointAt(to).x];
          build(bridge, (tip - a) / (b - a || 1));
          if (settled) {
            bridge.x = bridge.goal;
            bridge.energy = 0;
            bridge.arrived = bridge.built > 0.995;
            stand(bridge);
          }
        }
      };

      // Pin only when the whole crossing fits on screen; anything taller (a
      // short window, more jobs) scrolls normally and builds as it goes.
      const pins = wide && root.offsetHeight <= window.innerHeight + 2;
      let stopThread: () => void;
      if (pins) {
        ScrollTrigger.create({
          trigger: root,
          start: "top top",
          end: () => `+=${window.innerHeight * PIN}`,
          pin: true,
          refreshPriority: order,
        });
        let lengthAt: (progress: number) => number = () => 0;
        const lengthFor = (progress: number) => lengthAt(progress * (1 + PIN));
        const render = (self: ScrollTrigger, settled: boolean) => {
          thread.draw(lengthFor(self.progress));
          react(settled);
        };
        const trigger = ScrollTrigger.create({
          trigger: root,
          start: "top bottom",
          end: () => `+=${window.innerHeight * (1 + PIN)}`,
          refreshPriority: order,
          onUpdate: (self) => render(self, false),
        });
        thread.guide = { trigger, lengthAt: lengthFor };
        stopThread = thread.live(() => {
          const { [bridges[0].start]: from, [bridges[bridges.length - 1].end]: to } = thread.marks;
          const across = thread.pace("x", from, to, 0.3);
          const arrive = through([[0, 0], [1, from]]);
          const leave = through([[1 + PIN * 0.86, to], [1 + PIN, thread.length]]);
          lengthAt = (p) => {
            if (p < 1) return arrive(p);
            if (p < 1 + PIN * 0.86) return across((p - 1) / (PIN * 0.86));
            return leave(p);
          };
          render(trigger, true);
        });
      } else {
        stopThread = followScroll(thread, {
          root,
          order,
          enter: wide ? 1 : 0.85,
          exit: wide ? 1 : 0.85,
          onDraw: react,
        });
      }

      return () => {
        gsap.ticker.remove(walk);
        stopThread();
      };
    },
    [language],
  );

  return (
    <section
      id="experience"
      ref={sectionRef}
      data-arrive="0.92"
      className="relative py-16 md:py-24 lg:flex lg:min-h-svh lg:items-center lg:pb-14 lg:pt-24"
    >
      <div ref={glowRef} className="thread-glow" />
      <svg ref={threadRef} className="thread" aria-hidden="true" />

      <div className="relative mx-auto w-full space-y-24 px-6 max-lg:ps-10 lg:max-w-[min(1152px,80vw)] lg:px-0">
        {jobs.map((job, i) => {
          const [from, to = ""] = job.duration.split(" - ");
          return (
            <article key={`${job.company}-${job.duration}`}>
              <header className="grid gap-x-16 gap-y-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-end">
                {i === 0 && (
                  <SectionTitle text={t.experience.title} order={order} className="lg:whitespace-nowrap" />
                )}
                <div className="lg:justify-self-end lg:max-w-[460px]">
                  <h3 className="text-xl font-semibold lg:text-2xl">{job.role}</h3>
                  <p className="font-medium text-[var(--color-accent-secondary)]">
                    {job.company}
                    {job.companyNote && (
                      <span className="ms-2 font-normal text-[var(--color-text-secondary)]">{job.companyNote}</span>
                    )}
                  </p>
                  <p className="sr-only">{job.duration}</p>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">{job.description}</p>
                </div>
              </header>

              <div className="bridge" style={{ "--bays": job.achievements.length } as CSSProperties}>
                {/* Both banks, with the walker in between */}
                <div className="relative mt-14 flex items-end justify-between pb-2 lg:mt-[clamp(28px,7vh,72px)]" aria-hidden="true">
                  <span className="from text-2xl font-bold tabular-nums lg:text-[2.6rem] lg:leading-none">{from}</span>
                  <span className="to flex items-center gap-2 text-2xl font-bold lg:text-[2.6rem] lg:leading-none">
                    {to}
                  </span>
                  <div className="walker absolute bottom-0 start-0 w-[58px] lg:w-[92px]">
                    <img src="/assets/images/memoji-nav.png" alt="" width={500} height={500} className="block h-auto w-full" />
                  </div>
                </div>

                <div className="relative">
                  <div className="arches relative h-[84px] lg:h-[clamp(190px,31vh,270px)]">
                    <div className="deck" />
                    <svg className="struts" aria-hidden="true">
                      <path />
                    </svg>
                  </div>

                  <ul className="mt-8 space-y-4 lg:absolute lg:inset-0 lg:mt-0 lg:grid lg:grid-cols-[repeat(var(--bays),minmax(0,1fr))] lg:space-y-0">
                    {job.achievements.map((achievement) => (
                      <li
                        key={achievement}
                        className="achievement flex items-start gap-3 text-sm leading-relaxed lg:flex-col lg:items-center lg:justify-end lg:gap-2 lg:px-[17%] lg:pb-3 lg:text-center"
                      >
                        <CheckCircleIcon
                          className="mt-0.5 shrink-0 text-[var(--color-thread)] lg:mt-0"
                          sx={{ fontSize: { xs: 18, lg: 22 } }}
                        />
                        <span>{achievement}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Skills Used */}
              <ul className="mt-8 flex flex-wrap gap-2 lg:mt-7 lg:justify-center">
                {job.skills.map((skill) => (
                  <li
                    key={skill}
                    className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg-primary)] px-3 py-1 text-xs font-medium text-[var(--color-accent-secondary)]"
                  >
                    {skill}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </section>
  );
};

/** Half an ellipse standing on its ends, walked from one foot to the other. */
function arch(u: number, cx: number, base: number, rx: number, ry: number): [number, number] {
  return [cx - Math.cos(Math.PI * u) * rx, base - Math.sin(Math.PI * u) * ry];
}

/** Made it: a jump with a bit of squash on the landing. */
function cheer(body: HTMLElement) {
  gsap
    .timeline({ defaults: { overwrite: "auto" } })
    .set(body, { transformOrigin: "50% 100%" })
    .to(body, { scaleY: 0.86, scaleX: 1.08, duration: 0.12, ease: "power2.out" })
    .to(body, { y: -38, scaleY: 1.06, scaleX: 0.96, rotation: 8, duration: 0.26, ease: "power2.out" })
    .to(body, { y: 0, rotation: 0, duration: 0.24, ease: "power2.in" })
    .to(body, { scaleY: 0.9, scaleX: 1.06, duration: 0.07 })
    .to(body, { scaleY: 1, scaleX: 1, duration: 0.5, ease: "elastic.out(1, 0.5)" });
}

export default Experience;
