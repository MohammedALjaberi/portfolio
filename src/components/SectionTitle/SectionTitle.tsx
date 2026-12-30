import { useRef } from "react";
import { gsap } from "../../motion/gsap";
import { singingTitle, WEIGHT_STEP } from "../../motion/livingName";
import { useScene } from "../../motion/useScene";
import { Letters } from "../../motion/Words";

interface SectionTitleProps {
  text: string;
  /** The section's REFRESH_ORDER value. */
  order: number;
  className?: string;
}

/** Heading that arrives as a hairline and fills with ink. */
const SectionTitle = ({ text, order, className = "" }: SectionTitleProps) => {
  const ref = useRef<HTMLHeadingElement>(null);

  useScene(
    ref,
    ({ root, still, all }) => {
      if (still) return;
      const letters = all(".letter");
      const scrollTrigger = { trigger: root, start: "top 84%", refreshPriority: order };
      let entrance: gsap.core.Tween;
      if (letters.length) {
        entrance = gsap.from(letters, {
          fontWeight: 100,
          snap: { fontWeight: WEIGHT_STEP },
          opacity: 0,
          duration: 0.9,
          stagger: 0.035,
          ease: "power2.out",
          scrollTrigger,
        });
      } else {
        entrance = gsap.from(all(".word"), {
          opacity: 0,
          filter: "blur(14px)",
          yPercent: 20,
          duration: 0.9,
          stagger: 0.12,
          ease: "power3.out",
          scrollTrigger,
        });
      }
      return singingTitle(root, () => entrance.progress() === 1);
    },
    [text],
  );

  return (
    <h2
      ref={ref}
      aria-label={text}
      className={`text-[clamp(2.75rem,6.2vw,5.5rem)] font-bold leading-[1.05] rtl:leading-[1.35] text-[var(--color-text-primary)] ${className}`}
    >
      <Letters key={text} text={text} />
    </h2>
  );
};

export default SectionTitle;
