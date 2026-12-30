/**
 * One-line drawings: what each project does, drawn in a single stroke.
 *
 * Everything is authored in a 400 × 300 frame. The line walks in along the
 * ground on the left and walks out along the ground on the right, so drawings
 * can be chained. "Props" are the few things the line doesn't draw; they come to
 * life once it has passed.
 */
import type { ReactNode } from "react";
import { gsap } from "../../motion/gsap";
import type { Pen } from "../../motion/pen";

export const GROUND = 238;

export type DrawingName = "healing" | "weather" | "tasks" | "treeshake" | "recipe";

type Select = (selector: string) => Element[];
/** Where a point in the frame ended up on the page, as "x y". */
type Locate = (x: number, y: number) => string;

interface Drawing {
  draw: (pen: Pen) => void;
  props: ReactNode;
  /** Props that sit on top of the line instead of behind it. */
  above?: boolean;
  /**
   * Build the props' entrance onto a paused timeline. `at` converts a point in
   * the frame to where the line itself was drawn, for props made of the line;
   * call it late, because the answer changes with the layout.
   */
  perform: (tl: gsap.core.Timeline, one: Select, at: Locate) => void;
  /** What the finished picture does on an accent in the music. It ends where it started. */
  dance: (one: Select, power: number, at: Locate) => gsap.core.Animation;
}

const TAU = Math.PI * 2;

/** Therapy: a tangled line that finds its way out and turns into a heart. */
const healing: Drawing = {
  draw: (pen) => {
    const knot = (t: number): [number, number] => {
      const a = TAU * 4.3 * t + 2.6;
      const tilt = 0.4 + t * 8.2;
      const long = 68 - 9 * Math.sin(t * 11);
      const wide = long * (0.46 + 0.4 * Math.sin(t * 12 + 0.9));
      const u = long * Math.cos(a);
      const v = wide * Math.sin(a);
      return [112 + u * Math.cos(tilt) - v * Math.sin(tilt), 132 + u * Math.sin(tilt) + v * Math.cos(tilt)];
    };
    pen
      .into(knot, 170, 0.4)
      .to(222, 232, 12, 0.5)
      .to(294, 206, -43, 0.4)
      .to(357, 126, -92, 0.4)
      .to(326, 86, 182, 0.55)
      .to(294, 118, 116, 0.4)
      .turn(-116)
      .to(262, 86, 178, 0.4)
      .to(231, 126, 92, 0.55)
      .to(294, 206, 43, 0.4)
      .to(400, GROUND, 0, 0.45);
  },
  props: (
    <path
      className="heart-fill"
      d="M294 206 C323.8 178.2 358.4 166.7 357 126 C356 98.2 353.8 87 326 86 C307.9 85.4 301.9 101.7 294 118 C286.1 101.7 280.1 85.4 262 86 C234.2 87 232 98.2 231 126 C229.6 166.7 264.2 178.2 294 206Z"
      fill="var(--color-thread)"
    />
  ),
  perform: (tl, one) => {
    tl.fromTo(
      one(".heart-fill"),
      { opacity: 0, scale: 0.6, transformOrigin: "50% 55%" },
      { opacity: 0.28, scale: 1, duration: 0.7, ease: "power2.out" },
    );
  },
  // A heartbeat.
  dance: (one, power) =>
    gsap.fromTo(
      one(".heart-fill"),
      { scale: 1 + 0.2 * power, opacity: 0.28 + 0.6 * power },
      { scale: 1, opacity: 0.28, duration: 0.6, ease: "power2.out" },
    ),
};

/** Weather for the Kingdom: Riyadh's skyline, with the sun coming up behind it. */
const weather: Drawing = {
  draw: (pen) => {
    pen
      .line(20, GROUND).line(20, 198).line(48, 198).line(48, GROUND)
      .line(66, GROUND)
      // Al Faisaliah
      .line(97, 56).line(128, GROUND)
      .line(144, GROUND).line(144, 204).line(176, 204).line(176, GROUND)
      .line(194, GROUND)
      // Kingdom Centre: up one side, through the opening, over the bridge, down
      .line(205, 66)
      .trace((t) => [205 + 54 * t, 66 + 62 * (1 - (2 * t - 1) ** 2)], 28)
      .line(205, 66).line(259, 66).line(270, GROUND)
      .line(290, GROUND).line(290, 182).line(324, 182).line(324, GROUND)
      .line(346, GROUND).line(346, 208).line(372, 208).line(372, GROUND)
      .line(400, GROUND);
  },
  props: (
    <>
      <clipPath id="above-horizon">
        <rect x="-60" y="-60" width="520" height={GROUND + 60} />
      </clipPath>
      <g clipPath="url(#above-horizon)">
        <g className="sun">
          <circle cx="326" cy="98" r="27" fill="var(--sun)" />
          <g className="rays" stroke="var(--sun)" strokeWidth="5" strokeLinecap="round">
            {Array.from({ length: 10 }, (_, i) => {
              const a = (i / 10) * TAU;
              return (
                <line
                  key={i}
                  x1={326 + Math.cos(a) * 38}
                  y1={98 + Math.sin(a) * 38}
                  x2={326 + Math.cos(a) * 48}
                  y2={98 + Math.sin(a) * 48}
                />
              );
            })}
          </g>
        </g>
      </g>
      <path
        className="cloud"
        d="M12 78 a15 15 0 0 1 14 -15 a21 21 0 0 1 40 -3 a16 16 0 0 1 6 31 H26 a14 14 0 0 1 -14 -13Z"
        fill="var(--color-bg-primary)"
        stroke="var(--color-border)"
        strokeWidth="1.5"
      />
      <circle className="orb" cx="97" cy="112" r="8" fill="var(--sun)" />
    </>
  ),
  perform: (tl, one) => {
    const closed = { scale: 0, transformOrigin: "50% 50%" };
    tl.fromTo(one(".sun"), { y: 195 }, { y: 0, duration: 1.3, ease: "power3.out" })
      .fromTo(one(".cloud"), { x: -70, opacity: 0 }, { x: 0, opacity: 1, duration: 1.2, ease: "power2.out" }, 0.2)
      .fromTo(one(".orb"), closed, { scale: 1, duration: 0.5, ease: "back.out(3)" }, 0.3)
      .fromTo(one(".rays line"), closed, { scale: 1, duration: 0.35, stagger: 0.035, ease: "back.out(3)" }, 0.75);
  },
  // The sun flares up.
  dance: (one, power) =>
    gsap.fromTo(
      one(".rays"),
      { rotation: -54 * power, scale: 1 + 0.35 * power, svgOrigin: "326 98" },
      { rotation: 0, scale: 1, duration: 0.9, ease: "power3.out" },
    ),
};

const TASK_ROWS = [80, 150, 220];

/** Tasks: three rows of one winding list, ticked off as the line goes by. */
const tasks: Drawing = {
  draw: (pen) => {
    pen
      .to(28, 200, -90, 0.6)
      .line(28, 122)
      .to(72, 80, 0, 0.55)
      .line(322, 80)
      .to(322, 150, 180, 0.667)
      .line(98, 150)
      .to(98, 220, 0, 0.667)
      .line(296, 220)
      .to(400, GROUND, 0, 0.4);
  },
  above: true,
  props: TASK_ROWS.map((y) => (
    <g key={y} transform={`translate(98 ${y})`}>
      <g className="tick-body">
        <circle r="20" fill="var(--color-text-primary)" stroke="var(--stage)" strokeWidth="6" />
        <path
          className="tick-mark upright"
          d="M-8 0.5 L-2.5 6.5 L9 -6"
          fill="none"
          stroke="var(--color-bg-primary)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength="1"
          strokeDasharray="1"
        />
      </g>
    </g>
  )),
  perform: (tl, one) => {
    tl.fromTo(
      one(".tick-body"),
      { scale: 0, transformOrigin: "50% 50%" },
      { scale: 1, duration: 0.5, stagger: 0.16, ease: "back.out(2.4)" },
    ).fromTo(
      one(".tick-mark"),
      { strokeDashoffset: 1 },
      { strokeDashoffset: 0, duration: 0.3, stagger: 0.16, ease: "power2.out" },
      0.22,
    );
  },
  // Done, done, done.
  dance: (one, power) =>
    gsap.fromTo(
      one(".tick-body"),
      { scale: 1 + 0.45 * power },
      { scale: 1, duration: 0.55, stagger: 0.07, ease: "elastic.out(1, 0.5)" },
    ),
};

/** x, y: where it hangs. to: where it lands, and how it tumbles. */
const DEAD_CODE = [
  { label: "unused", y: 86, to: [-160, -6] },
  { label: "require()", y: 110, to: [126, 7] },
  { label: "barrel", y: 134, to: [-94, 8] },
];

/** Tree-shaking, literally: shake the tree and the dead code falls out. */
const treeshake: Drawing = {
  draw: (pen) => {
    const crown = (t: number): [number, number] => {
      const deg = 102 + 336 * t;
      const a = (deg * Math.PI) / 180;
      const puff = 1 + 0.15 * Math.abs(Math.sin(t * Math.PI * 7));
      return [200 + 92 * Math.cos(a) * puff, 106 + 60 * Math.sin(a) * puff];
    };
    pen.to(128, GROUND, 0, 0.3).to(178, 200, -84, 0.5).on("shake").to(181, 165, -90, 0.3);
    pen.trace(crown, 150);
    pen.turn(90).to(222, 200, 84, 0.3).on("base").to(272, GROUND, 0, 0.5).to(400, GROUND, 0, 0.3);
  },
  props: DEAD_CODE.map(({ label, y }) => (
    <g key={label} transform={`translate(200 ${y})`}>
      <g className="dead">
        <text
          className="upright"
          direction="ltr"
          textAnchor="middle"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          fontSize="15"
          fill="var(--color-text-secondary)"
        >
          {label}
        </text>
      </g>
    </g>
  )),
  perform: (tl, one, at) => {
    const shake = one(".shake");
    const sway = { angle: 0 };
    tl.fromTo(one(".dead"), { opacity: 0 }, { opacity: 1, duration: 0.35, stagger: 0.07 })
      .to(sway, {
        keyframes: { angle: [0, -4, 4, -3.4, 3, -1.6, 0] },
        duration: 0.95,
        ease: "sine.inOut",
        onUpdate: () => {
          const pose = `rotate(${sway.angle.toFixed(2)} ${at(200, 205)})`;
          shake.forEach((el) => el.setAttribute("transform", pose));
        },
      }, 0.3)
      .to(one(".dead"), {
        y: (i) => GROUND - 12 - DEAD_CODE[i].y,
        duration: 0.95,
        stagger: 0.12,
        ease: "bounce.out",
      }, 0.5)
      .to(one(".dead"), {
        x: (i) => DEAD_CODE[i].to[0],
        rotation: (i) => DEAD_CODE[i].to[1],
        opacity: 0.55,
        duration: 0.8,
        stagger: 0.12,
        ease: "power2.out",
      }, 0.5);
  },
  // Shaken again, and what lies on the ground hops.
  dance: (one, power, at) => {
    const shake = one(".shake");
    const sway = { angle: 8 * power };
    return gsap
      .timeline()
      .to(sway, {
        angle: 0,
        duration: 1,
        ease: "elastic.out(1.3, 0.2)",
        onUpdate: () => {
          const pose = `rotate(${sway.angle.toFixed(2)} ${at(200, 205)})`;
          shake.forEach((el) => el.setAttribute("transform", pose));
        },
      })
      .from(one(".dead"), { y: `-=${(34 * power).toFixed(1)}`, duration: 0.6, stagger: 0.04, ease: "bounce.out" }, 0);
  },
};

/** Finding recipes: a magnifying glass that turns out to be a frying pan. */
const recipe: Drawing = {
  draw: (pen) => {
    const [cx, cy, r] = [218, 116, 72];
    const rim = (deg: number): [number, number] => {
      const a = (deg * Math.PI) / 180;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    pen
      .to(58, GROUND, 0, 0.3)
      .to(100, 222, -45, 0.5)
      .line(...rim(142.5))
      .trace((t) => rim(142.5 + 345 * t), 72)
      .turn(135)
      .line(114, 236)
      .to(150, GROUND + 6, 0, 0.55)
      .to(400, GROUND, 0, 0.3);
  },
  props: (
    <g className="egg">
      <path
        d="M176 118 C170 92 196 72 220 78 C246 70 268 92 262 116 C270 142 244 162 220 154 C198 164 168 146 176 118Z"
        fill="var(--egg)"
        stroke="var(--stage-dot)"
        strokeWidth="2"
      />
      <circle cx="222" cy="114" r="19" fill="var(--sun)" />
    </g>
  ),
  perform: (tl, one) => {
    const egg = one(".egg");
    tl.fromTo(egg, { opacity: 0 }, { opacity: 1, duration: 0.1 })
      .fromTo(egg, { y: -34, scale: 0.5, rotation: -40, svgOrigin: "220 116" }, { y: -52, scale: 0.86, rotation: 60, duration: 0.32, ease: "power2.out" }, 0)
      .to(egg, { y: 0, scale: 1, rotation: 180, duration: 0.3, ease: "power2.in" })
      .to(egg, { scaleX: 1.12, scaleY: 0.86, duration: 0.09, ease: "power1.out" })
      .to(egg, { scaleX: 1, scaleY: 1, duration: 0.5, ease: "elastic.out(1, 0.45)" });
  },
  // Tossed in the pan; turned over if the accent is worth it.
  dance: (one, power) => {
    const egg = one(".egg");
    const turn = power > 0.7 ? 360 : 0;
    return gsap
      .timeline()
      .fromTo(egg, { y: 0, rotation: 180 }, { y: -54 * power, rotation: 180 + turn / 2, duration: 0.2, ease: "power2.out" })
      .to(egg, { y: 0, rotation: 180 + turn, duration: 0.22, ease: "power2.in" })
      .to(egg, { scaleX: 1.1, scaleY: 0.88, duration: 0.07 })
      .to(egg, { scaleX: 1, scaleY: 1, duration: 0.4, ease: "elastic.out(1, 0.45)" });
  },
};

export const DRAWINGS: Record<DrawingName, Drawing> = { healing, weather, tasks, treeshake, recipe };
