import { useRef } from "react";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import usePortfolioStore from "../../store/usePortfolioStore";
import { TRANS } from "../../constants/translations";
import { gsap, ScrollTrigger, REFRESH_ORDER } from "../../motion/gsap";
import { Thread } from "../../motion/thread";
import { useScene } from "../../motion/useScene";
import { Letters, Words } from "../../motion/Words";
import { kashidaName, weightName } from "../../motion/livingName";
import { hasMusic, startMusic } from "../../music/sound";

/** The entrance plays once per visit, not every time the language changes. */
let introduced = false;

/** Arabic words get a box whose width can follow the stretching kashida. */
const ArabicName = ({ text }: { text: string }) => (
  <span aria-hidden="true">
    {text.split(" ").map((word, i) => (
      // Its length keeps changing, so on phones the line break has to be fixed.
      <span key={i} className="max-sm:block">
        {i > 0 && " "}
        <span className="name-word">
          <span className="name-ink">{word}</span>
        </span>
      </span>
    ))}
  </span>
);

const Hero = () => {
  const language = usePortfolioStore((state) => state.language);
  const isMusicOn = usePortfolioStore((state) => state.isMusicOn);
  const t = TRANS[language];
  const [wave, ...greeting] = t.hero.greeting.split(" ");

  const heroRef = useRef<HTMLElement>(null);
  const threadRef = useRef<SVGSVGElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  useScene(
    heroRef,
    ({ root, wide, still, one, all }) => {
      const title = one(".hero-title");
      const scrollHint = one(".hero-scroll");

      const thread = new Thread({
        root,
        svg: threadRef.current!,
        glow: glowRef.current,
        route: (pen, { W, H, box }) => {
          const line = box(title);
          const y = line.bottom + H * 0.012;
          pen.start(line.x, y + 3, -4);
          pen.to(line.end, y, 3, 0.3).mark("underline");
          if (wide) {
            const low = H - y;
            pen
              .to(W * 0.785, y + low * 0.16, -24, 0.35)
              .loop(low * 0.13, -1, W * 0.016)
              .to(W * 0.89, y + low * 0.36, 96, 0.5)
              .to(W * 0.7, y + low * 0.74, 176, 0.42)
              .to(W * 0.5, H, 90, 0.5);
          } else {
            pen
              .to(W - 12, y + 74, 91, 0.6)
              .to(W - 14, H * 0.84, 94, 0.3)
              .to(W * 0.5, H, 90, 0.5);
          }
        },
      });

      if (still) {
        return thread.live(() => thread.draw(thread.length));
      }

      const name = language === "ar" ? kashidaName(one("h1")) : weightName(one("h1"));

      // The underline is drawn by the entrance; everything after it by scrolling.
      const underline = { drawn: introduced ? 1 : 0 };
      let pace: (progress: number) => number = () => 0;
      let away = 0;
      const render = () => {
        const start = thread.marks.underline ?? 0;
        thread.draw(start * underline.drawn + (pace(away) - start));
      };
      const leave = ScrollTrigger.create({
        trigger: root,
        start: "top top",
        end: "bottom 85%",
        refreshPriority: REFRESH_ORDER.hero,
        onUpdate: (self) => {
          away = self.progress;
          render();
        },
      });
      thread.guide = { trigger: leave, lengthAt: (progress) => pace(progress) };
      const stopThread = thread.live(() => {
        pace = thread.pace("y", thread.marks.underline, thread.length, 0.35);
        away = leave.progress;
        name.measure();
        render();
      });

      // As the line pulls away it takes the ink of the name with it.
      gsap
        .timeline({
          scrollTrigger: {
            trigger: root,
            start: "top top",
            end: "bottom 25%",
            scrub: true,
            refreshPriority: REFRESH_ORDER.hero,
            onUpdate: (self) => name.drain(self.progress),
          },
        })
        .to(scrollHint, { opacity: 0, duration: 0.12 }, 0)
        .to(all(".hero-drift"), { yPercent: -14, ease: "none", duration: 1 }, 0);

      const words = all(".hero-title .word, .hero-bio .word");
      const intro = gsap.timeline({ paused: true, defaults: { ease: "power3.out" } });
      intro
        .set(root.querySelector(".hero-copy"), { visibility: "visible" })
        .call(() => name.enter())
        .from(all("h1 .letter, h1 .name-word"), {
          opacity: 0,
          filter: "blur(12px)",
          duration: 0.8,
          stagger: language === "ar" ? 0.16 : 0.028,
          clearProps: "filter,opacity",
        })
        .from(".hero-greeting", { opacity: 0, y: 12, duration: 0.6 }, 0.1)
        .from(
          words,
          {
            opacity: 0,
            filter: "blur(8px)",
            y: 8,
            duration: 0.6,
            stagger: 0.012,
            clearProps: "filter,opacity,transform",
          },
          0.35,
        )
        .to(underline, { drawn: 1, duration: 0.8, ease: "power2.inOut", onUpdate: render }, 0.5)
        .from([".hero-invite", ".hero-hint"], { opacity: 0, y: -10, duration: 0.6, clearProps: "opacity,transform" }, 1.1);
      gsap.fromTo(
        ".hero-wave",
        { rotation: -8 },
        { rotation: 16, duration: 0.22, repeat: 7, yoyo: true, ease: "sine.inOut", delay: 0.7, clearProps: "transform" },
      );
      gsap.to(".hero-arrow", { y: 8, duration: 1, ease: "sine.inOut", repeat: -1, yoyo: true });

      let alive = true;
      if (introduced) {
        intro.progress(1);
      } else {
        // Never hold the page hostage to a font download.
        const family = language === "ar" ? "TheYearofHandicrafts" : "Onest";
        const patience = new Promise((done) => setTimeout(done, 700));
        const font = document.fonts.load(`800 1em ${family}`, t.hero.name);
        Promise.race([font, patience]).then(() => {
          if (!alive) return;
          introduced = true;
          name.measure();
          intro.play();
        });
      }

      const onMove = (e: PointerEvent) => {
        if (e.pointerType === "mouse") name.point({ x: e.clientX, y: e.clientY });
      };
      const onLeave = () => name.point(null);
      root.addEventListener("pointermove", onMove, { passive: true });
      root.addEventListener("pointerleave", onLeave);

      return () => {
        alive = false;
        root.removeEventListener("pointermove", onMove);
        root.removeEventListener("pointerleave", onLeave);
        name.destroy();
        stopThread();
      };
    },
    [language],
  );

  return (
    <section
      id="home"
      ref={heroRef}
      className="relative flex min-h-svh items-center justify-center pt-20"
    >
      <div ref={glowRef} className="thread-glow" />

      <div className="hero-copy relative z-10 w-full px-6 pb-16 text-center" key={language}>
        <div className="hero-drift">
          <p className="hero-greeting mb-3 text-lg font-semibold md:text-2xl">
            <span className="hero-wave inline-block origin-[70%_80%]">{wave}</span> {greeting.join(" ")}
          </p>

          <h1
            aria-label={t.hero.name}
            className="mx-auto mb-5 font-extrabold tracking-[-0.035em] sm:whitespace-nowrap ltr:max-w-[7em] ltr:text-[15.4vw] ltr:leading-[0.98] sm:ltr:max-w-none sm:ltr:text-[clamp(3.25rem,8.1vw,9rem)] rtl:text-[13vw] rtl:leading-[1.5] rtl:tracking-normal sm:rtl:text-[clamp(4.5rem,9.6vw,10.5rem)] sm:rtl:leading-[1.4]"
          >
            {language === "ar" ? <ArabicName text={t.hero.name} /> : <Letters text={t.hero.name} />}
          </h1>
        </div>

        <h2 className="hero-title inline-block text-[clamp(1.6rem,3.1vw,2.9rem)] font-semibold leading-tight">
          <Words text={t.hero.title} />
        </h2>

        <p className="hero-bio mx-auto mt-12 max-w-[min(620px,100vw-4.5rem)] text-base leading-relaxed text-[var(--color-text-secondary)] md:mt-14 md:text-xl">
          <Words text={t.hero.bio} />
        </p>

        {/* The entrance fades the wrapper; the button fades by itself once the music is on. */}
        {hasMusic && (
          <div className="hero-invite mt-9">
            <button
              type="button"
              onClick={startMusic}
              inert={isMusicOn}
              className="hero-play group inline-flex items-center gap-2.5 rounded-full border border-[var(--color-border)] bg-[var(--color-bg-primary)] py-2 pe-5 ps-2 text-sm font-semibold transition-[opacity,border-color] duration-300 hover:border-[var(--color-thread)] md:text-base inert:opacity-0"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-thread)] text-black transition-[scale] duration-300 group-hover:scale-110">
                <PlayArrowRoundedIcon sx={{ fontSize: 24 }} />
              </span>
              {t.music.play}
            </button>
          </div>
        )}
      </div>

      <svg ref={threadRef} className="thread z-20" aria-hidden="true" />

      <div className="hero-scroll motion-reduce:hidden absolute bottom-6 left-1/2 z-10 -translate-x-1/2 text-[var(--color-text-secondary)]">
        <div className="hero-hint flex flex-col items-center gap-1">
          <span className="hidden text-sm md:block">{t.hero.scroll}</span>
          <KeyboardArrowDownIcon className="hero-arrow" sx={{ fontSize: 26 }} />
        </div>
      </div>
    </section>
  );
};

export default Hero;
