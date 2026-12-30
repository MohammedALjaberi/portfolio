/**
 * Impact: what a hard accent does to the page. A diamond-shaped shock wave opens
 * from the tip of the line, ink flies off the nib, and everything the wave
 * passes is knocked outwards for a moment. All of it starts at the tip, because
 * that is where the pen just hit the paper.
 */
import { gsap, ScrollSmoother } from "../motion/gsap";
import type { Hit } from "../motion/pulse";

/** Things that feel the wave. The drawings and the Send button hold on to the line instead. */
const LOOSE = [
  "h1, h2, h3",
  ".hero-greeting, .hero-title, .hero-bio, .hero-play",
  ".memoji, .stats > *, .statement, .highlight",
  ".bead, .skill-card",
  ".project-copy > :not(h3)",
  ".achievement, .walker",
  ".contact-lead, .contact-field, .contact-info > *",
].join(", ");

/** How fast the shock wave opens, in px/s. */
const SPEED = 1900;

interface Ring {
  x: number;
  y: number;
  power: number;
  age: number;
}

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  turn: number;
  spin: number;
  age: number;
  life: number;
}

export interface Point {
  x: number;
  y: number;
  /** Heading of the line, in degrees. */
  angle: number;
}

export function createImpact(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  let rings: Ring[] = [];
  let drops: Drop[] = [];
  let ink = "";
  let scale = 1;
  let running = false;

  const resize = () => {
    // Sharp enough for shapes that never stand still.
    scale = Math.min(window.devicePixelRatio, 1.5);
    canvas.width = window.innerWidth * scale;
    canvas.height = window.innerHeight * scale;
  };
  resize();
  window.addEventListener("resize", resize);

  const diamond = (x: number, y: number, r: number, turn = 0) => {
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = turn + (i * Math.PI) / 2;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
  };

  const frame = (_time: number, delta: number) => {
    const dt = Math.min(delta, 50) / 1000;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.strokeStyle = ctx.fillStyle = ink;

    rings = rings.filter((ring) => (ring.age += dt) < 0.35 + 0.55 * ring.power);
    for (const { x, y, power, age } of rings) {
      if (age < 0) continue;
      const left = 1 - age / (0.35 + 0.55 * power);
      ctx.globalAlpha = 0.7 * left * left * power;
      ctx.lineWidth = 1 + 16 * power * left * left;
      diamond(x, y, 14 + SPEED * age * (0.55 + 0.45 * left));
      ctx.stroke();
    }

    drops = drops.filter((drop) => (drop.age += dt) < drop.life);
    ctx.globalAlpha = 1;
    for (const drop of drops) {
      drop.vy += 1500 * dt;
      drop.vx *= Math.exp(-1.6 * dt);
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;
      drop.turn += drop.spin * dt;
      diamond(drop.x, drop.y, drop.size * (1 - drop.age / drop.life), drop.turn);
      ctx.fill();
    }

    if (!rings.length && !drops.length) {
      running = false;
      gsap.ticker.remove(frame);
    }
  };

  const knock = ({ x, y }: Point, power: number) => {
    const { innerWidth: w, innerHeight: h } = window;
    // Look first, move after: reading positions in between would be slow.
    const hit = [...document.querySelectorAll<HTMLElement>(LOOSE)].flatMap((el) => {
      const box = el.getBoundingClientRect();
      if (!box.width || box.right < 0 || box.left > w || box.bottom < 0 || box.top > h) return [];
      const dx = Math.min(Math.max(x, box.left), box.right) - x + (box.left + box.width / 2 - x) * 0.25;
      const dy = Math.min(Math.max(y, box.top), box.bottom) - y + (box.top + box.height / 2 - y) * 0.25;
      return [{ el, dx, dy, distance: Math.hypot(dx, dy) || 1 }];
    });
    for (const { el, dx, dy, distance } of hit) {
      const push = (20 * power * power) / (1 + distance / 900);
      const [a, b] = [(dx / distance) * push, (dy / distance) * push];
      el.animate(
        [
          { translate: "0 0" },
          { translate: `${a}px ${b}px`, offset: 0.14, easing: "ease-out" },
          { translate: `${a * -0.22}px ${b * -0.22}px`, offset: 0.48, easing: "ease-in-out" },
          { translate: "0 0" },
        ],
        // On top of whatever else is moving it.
        { duration: 620, delay: (distance / SPEED) * 1000, composite: "add" },
      );
    }
  };

  const shake = ({ angle }: Point, power: number) => {
    // Without the smoother, pinned scenes are position: fixed, and moving
    // anything around them would tear them loose.
    if (!ScrollSmoother.get()) return;
    const a = (angle * Math.PI) / 180;
    const kick = 13 * power * power;
    gsap.fromTo(
      "#smooth-content > *",
      { x: Math.cos(a) * kick, y: Math.sin(a) * kick },
      { x: 0, y: 0, duration: 0.55, ease: "elastic.out(1, 0.28)", overwrite: true, clearProps: "transform" },
    );
  };

  return {
    /** A strong accent at the tip of the line. */
    strike(at: Point, { power, tone, moment }: Hit) {
      ink = getComputedStyle(document.documentElement).getPropertyValue("--color-thread");
      const waves = moment ? 3 : 1;
      for (let i = 0; i < waves; i++) rings.push({ x: at.x, y: at.y, power, age: -0.09 * i });

      // Ink leaves the nib the way it was moving, high notes further than low ones.
      const heading = (at.angle * Math.PI) / 180;
      const count = Math.round((moment ? 46 : 5 + 15 * tone) * power);
      for (let i = 0; i < count; i++) {
        const a = heading + (Math.random() - 0.5) * (moment ? Math.PI * 2 : 2.4);
        const speed = (220 + 760 * Math.random()) * power * (0.7 + 0.6 * tone);
        drops.push({
          x: at.x,
          y: at.y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed - 260 * power,
          size: 2.5 + 7.5 * Math.random() ** 2 * (moment ? 1.6 : 1),
          turn: Math.random() * 3,
          spin: (Math.random() - 0.5) * 16,
          age: 0,
          life: 0.45 + 0.55 * Math.random(),
        });
      }
      if (!running) {
        running = true;
        gsap.ticker.add(frame);
      }
      knock(at, power);
      if (power > 0.6) shake(at, moment ? 1.5 : power);
    },
    destroy() {
      gsap.ticker.remove(frame);
      window.removeEventListener("resize", resize);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
  };
}
