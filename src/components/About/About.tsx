import { useRef } from "react";
import GpsFixedIcon from "@mui/icons-material/GpsFixed";
import PhoneIphoneIcon from "@mui/icons-material/PhoneIphone";
import RocketLaunchIcon from "@mui/icons-material/RocketLaunch";
import BrushIcon from "@mui/icons-material/Brush";
import usePortfolioStore from "../../store/usePortfolioStore";
import { TRANS } from "../../constants/translations";
import SectionTitle from "../SectionTitle/SectionTitle";
import { gsap, ScrollTrigger, REFRESH_ORDER } from "../../motion/gsap";
import { Thread, through } from "../../motion/thread";
import { followScroll } from "../../motion/followScroll";
import { onHit } from "../../motion/pulse";
import { useScene } from "../../motion/useScene";
import { Words } from "../../motion/Words";

const order = REFRESH_ORDER.about;

/** Viewport height at which the hero hands the line over. */
const ENTER = 0.85;
/** How long the scene stays pinned, in viewport heights. */
const PIN = 1.1;

// Personal highlights
const HIGHLIGHTS = [
  { icon: <GpsFixedIcon className="text-[var(--color-thread)]" />, text: "Clean Code" },
  { icon: <PhoneIphoneIcon className="text-[var(--color-thread)]" />, text: "Responsive Design" },
  { icon: <RocketLaunchIcon className="text-[var(--color-thread)]" />, text: "Performance" },
  { icon: <BrushIcon className="text-[var(--color-thread)]" />, text: "UI/UX Focus" },
];

const About = () => {
  const language = usePortfolioStore((state) => state.language);
  const t = TRANS[language];

  const sectionRef = useRef<HTMLElement>(null);
  const backRef = useRef<SVGSVGElement>(null);
  const frontRef = useRef<SVGSVGElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  const stats = [
    { number: 2, label: t.stats.experienceYears },
    { number: 5, label: t.stats.projects },
    { number: 7, label: t.stats.technologies },
  ];

  useScene(
    sectionRef,
    ({ root, wide, still, one, all }) => {
      const face = one(".memoji");
      const statsRow = one(".stats");

      const thread = new Thread({
        root,
        svg: frontRef.current!,
        layers: { back: backRef.current! },
        glow: glowRef.current,
        route: (pen, { W, H, box }) => {
          const f = box(face);
          const cx = f.cx;
          const cy = f.y + f.h * 0.52;
          // Wider than the head, but never off the edge of a small screen.
          const rx = Math.min(f.w * (wide ? 0.64 : 0.6), cx - 22);
          const ry = f.h * 0.3;
          const drop = f.h * 0.14;
          // A lasso seen slightly from above: the far side passes behind the
          // head, the near side crosses in front of the chin.
          const lasso = (from: number, to: number) => (u: number): [number, number] => {
            const a = ((from + (to - from) * u) * Math.PI) / 180;
            const fall = drop * ((from + (to - from) * u - 90) / 360);
            return [cx + rx * Math.cos(a), cy - ry * Math.sin(a) + fall];
          };
          const [bx, by] = lasso(80, 80)(0);

          pen.on("back").start(W * 0.5, 0, 90);
          pen.to(bx, by, 182, 0.5, 0.45).mark("catch").trace(lasso(80, 176), 26);
          pen.on("base").trace(lasso(176, 364), 48);
          pen.on("back").trace(lasso(364, 530), 44).mark("released");
          if (wide) {
            const s = box(statsRow);
            pen.to(Math.max(14, s.x - 34), s.bottom, 90, 0.4).to(W * 0.1, H, 90, 0.45);
          } else {
            pen.to(13, f.bottom + 70, 92, 0.45).to(13, H, 90, 0.3);
          }
        },
      });

      if (still) return thread.live(() => thread.draw(thread.length));

      const words = all(".statement .word");
      const outOfFocus = { opacity: 0.13, filter: "blur(5px)" };
      const inFocus = { opacity: 1, filter: "blur(0px)", ease: "none" };

      let stopThread: () => void;
      if (wide) {
        gsap
          .timeline({
            scrollTrigger: {
              trigger: root,
              start: "top top",
              end: () => `+=${window.innerHeight * PIN}`,
              pin: true,
              scrub: true,
              refreshPriority: order,
            },
          })
          .fromTo(words, outOfFocus, { ...inFocus, duration: 0.1, stagger: { amount: 0.72 } }, 0)
          .from(all(".highlight"), { opacity: 0, y: 14, duration: 0.1, stagger: 0.03, ease: "none" }, 0.72)
          .to({}, { duration: 0.05 });

        let lengthAt: (progress: number) => number = () => 0;
        const lengthFor = (progress: number) => lengthAt(progress * (ENTER + PIN));
        const render = (self: ScrollTrigger) => thread.draw(lengthFor(self.progress));
        const trigger = ScrollTrigger.create({
          trigger: root,
          start: `top ${ENTER * 100}%`,
          end: () => `+=${window.innerHeight * (ENTER + PIN)}`,
          refreshPriority: order,
          onUpdate: render,
        });
        thread.guide = { trigger, lengthAt: lengthFor };
        stopThread = thread.live(() => {
          lengthAt = through([
            [0, 0],
            [ENTER * 0.92, thread.marks.catch],
            [ENTER + PIN * 0.72, thread.marks.released],
            [ENTER + PIN, thread.length],
          ]);
          render(trigger);
        });
      } else {
        gsap.fromTo(words, outOfFocus, {
          ...inFocus,
          stagger: 0.1,
          scrollTrigger: {
            trigger: one(".statement"),
            start: "top 82%",
            end: "bottom 52%",
            scrub: true,
            refreshPriority: order,
          },
        });
        stopThread = followScroll(thread, { root, order, enter: ENTER, exit: 0.8 });
      }

      // Numbers count up once, when they first come into view.
      all(".stat-number").forEach((el, i) => {
        const goal = Number(el.dataset.value);
        const count = { value: 0 };
        gsap.to(count, {
          value: goal,
          duration: 0.9 + i * 0.25,
          ease: "power2.out",
          onUpdate: () => {
            el.textContent = `${Math.round(count.value)}+`;
          },
          scrollTrigger: { trigger: statsRow, start: "top 88%", refreshPriority: order },
        });
      });

      // The portrait floats, and turns to look at the pointer.
      gsap.to(face, { y: -10, duration: 3.4, ease: "sine.inOut", repeat: -1, yoyo: true });
      const look = one(".memoji-look");
      gsap.set(look, { transformPerspective: 700 });
      const turn = { duration: 0.9, ease: "power3.out" };
      const ry = gsap.quickTo(look, "rotationY", turn);
      const rx = gsap.quickTo(look, "rotationX", turn);
      const x = gsap.quickTo(look, "x", turn);
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        const r = face.getBoundingClientRect();
        const dx = gsap.utils.clamp(-1, 1, (e.clientX - r.left - r.width / 2) / (window.innerWidth * 0.5));
        const dy = gsap.utils.clamp(-1, 1, (e.clientY - r.top - r.height / 2) / (window.innerHeight * 0.5));
        ry(dx * 22);
        rx(dy * -16);
        x(dx * 12);
      };
      root.addEventListener("pointermove", onMove, { passive: true });

      // …and nods along to music.
      const head = one(".memoji img");
      const stopNodding = onHit(({ power }) => {
        if (power < 0.25 || !thread.drawn) return;
        gsap.fromTo(
          head,
          { scaleY: 1 - 0.12 * power, scaleX: 1 + 0.07 * power, transformOrigin: "50% 100%" },
          { scaleY: 1, scaleX: 1, duration: 0.7, ease: "elastic.out(1, 0.4)", overwrite: true },
        );
      });

      return () => {
        root.removeEventListener("pointermove", onMove);
        stopNodding();
        stopThread();
      };
    },
    [language],
  );

  return (
    <section id="about" ref={sectionRef} data-arrive="0.96" className="relative py-16 md:py-24 lg:flex lg:min-h-svh lg:items-center">
      <div ref={glowRef} className="thread-glow" />
      <svg ref={backRef} className="thread" aria-hidden="true" />

      <div className="relative z-10 mx-auto w-full max-w-[1200px] px-6 max-lg:ps-10">
        <div className="grid items-center gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20">
          {/* Portrait & stats */}
          <div className="mx-auto flex w-full max-w-[380px] flex-col items-center">
            <div className="memoji w-[230px] md:w-[300px] lg:w-[330px]">
              <div className="memoji-look">
                <img
                  src="/assets/images/memoji-nav.png"
                  alt="Mohammed Aljaberi Memoji"
                  width={500}
                  height={500}
                  className="h-auto w-full drop-shadow-2xl"
                />
              </div>
            </div>

            <dl className="stats mt-10 grid w-full grid-cols-3 gap-3 lg:mt-12">
              {stats.map((stat) => (
                <div key={stat.label} className="glass flex flex-col-reverse items-center justify-end rounded-2xl px-2 py-4 text-center">
                  <dt className="mt-1 text-xs leading-tight text-[var(--color-text-secondary)]">{stat.label}</dt>
                  <dd className="stat-number text-3xl font-bold tabular-nums" data-value={stat.number}>
                    {stat.number}+
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Content Side */}
          <div>
            <SectionTitle text={t.about.title} order={order} className="mb-6" />

            <p
              key={language}
              className="statement text-[clamp(1.3rem,2.15vw,2rem)] font-medium leading-[1.42] tracking-[-0.012em] rtl:leading-[1.75] rtl:tracking-normal"
            >
              <Words text={t.about.description} />
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              {HIGHLIGHTS.map((highlight) => (
                <div
                  key={highlight.text}
                  className="highlight glass flex items-center gap-2 rounded-full px-4 py-2 text-sm text-[var(--color-text-secondary)]"
                >
                  {highlight.icon}
                  <span>{highlight.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <svg ref={frontRef} className="thread z-20" aria-hidden="true" />
    </section>
  );
};

export default About;
