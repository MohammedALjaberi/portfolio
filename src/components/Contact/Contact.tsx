import { toast } from "sonner";
import { useRef } from "react";
import { useForm, SubmitHandler } from "react-hook-form";
import emailjs from "@emailjs/browser";
import EmailIcon from "@mui/icons-material/Email";
import LinkedInIcon from "@mui/icons-material/LinkedIn";
import GitHubIcon from "@mui/icons-material/GitHub";
import SendIcon from "@mui/icons-material/Send";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import usePortfolioStore from "../../store/usePortfolioStore";
import { TRANS } from "../../constants/translations";
import SectionTitle from "../SectionTitle/SectionTitle";
import { gsap, REFRESH_ORDER } from "../../motion/gsap";
import { Thread } from "../../motion/thread";
import { followScroll } from "../../motion/followScroll";
import { onHit } from "../../motion/pulse";
import { prefersStill, scrollToSection } from "../../motion/scroll";
import { useScene } from "../../motion/useScene";

const order = REFRESH_ORDER.contact;

interface ContactFormInputs {
  name: string;
  email: string;
  message: string;
}

const Contact = () => {
  const language = usePortfolioStore((state) => state.language);
  const t = TRANS[language];

  // Dynamic Contact Info based on language
  const contactInfo = [
    {
      label: t.contact.email,
      value: "aljabri606@gmail.com",
      href: "mailto:aljabri606@gmail.com",
      icon: <EmailIcon />,
    },
    {
      label: t.contact.linkedin,
      value: "linkedin.com/in/mohammed-aljaberi",
      href: "https://www.linkedin.com/in/mohammed-aljaberi/",
      icon: <LinkedInIcon />,
    },
    {
      label: t.contact.github,
      value: "github.com/MohammedALjaberi",
      href: "https://github.com/MohammedALjaberi",
      icon: <GitHubIcon />,
    },
  ];

  /* Removed manual formData state */
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormInputs>();

  const sectionRef = useRef<HTMLElement>(null);
  const threadRef = useRef<SVGSVGElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const planeRef = useRef<HTMLSpanElement>(null);

  /** The message is on its way: the plane leaves, and a new one taxis in. */
  const takeOff = () => {
    if (prefersStill()) return;
    const dir = language === "ar" ? -1 : 1;
    gsap
      .timeline({ defaults: { overwrite: "auto" } })
      .to(planeRef.current, { x: -10 * dir, rotation: -14 * dir, duration: 0.22, ease: "power2.out" })
      .to(planeRef.current, { x: 260 * dir, y: -130, rotation: -26 * dir, duration: 0.65, ease: "power2.in" })
      .set(planeRef.current, { x: -44 * dir, y: 18, opacity: 0 })
      .to(planeRef.current, { x: 0, y: 0, rotation: 0, opacity: 1, duration: 0.6, ease: "power3.out" }, "+=0.35");
  };

  // The line ends here: it writes a flourish, draws the outline of the Send
  // button, and fills it in.
  useScene(
    sectionRef,
    ({ root, wide, still, one, all }) => {
      const send = sendRef.current!;
      const cards = one(".contact-info");

      const thread = new Thread({
        root,
        svg: threadRef.current!,
        glow: glowRef.current,
        route: (pen, { W, box }) => {
          const b = box(send);
          const r = b.h / 2;
          if (wide) {
            const c = box(cards);
            const loop = gsap.utils.clamp(18, 40, (b.y - c.bottom) * 0.4);
            pen
              .start(W * 0.88, 0, 90)
              .to(W * 0.88, c.cy, 92, 0.4)
              .to(c.x + c.w * 0.62, c.bottom + 2 * loop + 24, 184, 0.62)
              .loop(loop, 1, 50);
          } else {
            pen.start(W - 11, 0, 90).to(W - 11, b.y - 70, 90, 0.3);
          }
          pen.to(b.end - r, b.y, 180, 0.5).mark("button").press(0.55);
          pen.trace(pill(b.x, b.y, b.w, b.h), 90);
        },
      });

      const arm = () => {
        send.dataset.armed = String(thread.length > 0 && thread.drawn >= thread.length - 1);
      };

      if (still) {
        return thread.live(() => {
          thread.draw(thread.length);
          arm();
        });
      }

      const settle = (targets: Element[], trigger: Element, from: gsap.TweenVars) =>
        gsap.from(targets, {
          opacity: 0,
          duration: 0.8,
          stagger: 0.09,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: { trigger, start: "top 86%", refreshPriority: order },
          ...from,
        });
      settle(all(".contact-lead"), one(".contact-lead"), { y: 24 });
      settle(all(".contact-field"), one(".contact-field"), { y: 40 });
      settle(all(".contact-info > *"), cards, {
        x: wide ? (getComputedStyle(root).direction === "rtl" ? -60 : 60) : 0,
        y: wide ? 0 : 30,
      });

      const stopFollowing = followScroll(thread, {
        root,
        order,
        enter: wide ? 1 : 0.85,
        exit: 0.72,
        until: send,
        onDraw: arm,
      });
      // The song ends where the line does, and lets the plane out of its outline.
      const stopWaiting = onHit(({ moment }) => moment === "finale" && takeOff());
      return () => {
        stopWaiting();
        stopFollowing();
      };
    },
    [language],
  );

  const onSubmit: SubmitHandler<ContactFormInputs> = async (data) => {
    try {
      const serviceId = import.meta.env.VITE_EMAILJS_SERVICE_ID;
      const templateId = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
      const publicKey = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;

      if (!serviceId || !templateId || !publicKey) {
        toast.error("Configuration missing. Please check .env file.");
        return;
      }

      const templateParams = {
        from_name: data.name,
        user_name: data.name,
        to_name: "Mohammed Aljaberi",
        from_email: data.email,
        email: data.email,
        reply_to: data.email,
        message: data.message,
      };

      await emailjs.send(serviceId, templateId, templateParams, publicKey);

      takeOff();
      toast.success(t.contact.alertSuccess);
      reset();
    } catch (error) {
      toast.error("Failed to send message. Please try again later.");
    }
  };

  const fieldClass = (invalid: boolean) =>
    `w-full px-4 py-3 bg-[var(--color-bg-glass)] border rounded-xl text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] outline-none transition-[border-color,box-shadow] duration-200 ${
      invalid
        ? "border-red-500 focus:border-red-500"
        : "border-[var(--color-border)] focus:border-[#1ae66b] focus:ring-2 focus:ring-[rgba(26,230,107,0.3)]"
    }`;

  return (
    <section id="contact" ref={sectionRef} className="relative py-16 md:py-24">
      <div ref={glowRef} className="thread-glow" />
      <svg ref={threadRef} className="thread" aria-hidden="true" />

      <div className="relative z-10 mx-auto max-w-[1200px] px-6">
        {/* Section Header */}
        <div className="mb-12 text-center">
          <SectionTitle text={t.contact.title} order={order} className="mb-4" />
          <p className="contact-lead mx-auto max-w-[600px] text-lg text-[var(--color-text-secondary)]">
            {t.contact.description}
          </p>
        </div>

        <div className="mx-auto flex max-w-[1000px] flex-col items-start gap-10 md:flex-row md:gap-12">
          {/* Contact Form */}
          <form className="w-full space-y-4 md:w-1/2" onSubmit={handleSubmit(onSubmit)}>
            <div className="contact-field">
              <label htmlFor="name" className="mb-2 block text-sm font-medium text-[var(--color-text-secondary)]">
                {t.contact.nameLabel}
              </label>
              <input
                id="name"
                autoComplete="name"
                {...register("name", { required: true })}
                aria-invalid={!!errors.name}
                className={fieldClass(!!errors.name)}
                placeholder={t.contact.namePlaceholder}
              />
            </div>

            <div className="contact-field">
              <label htmlFor="email" className="mb-2 block text-sm font-medium text-[var(--color-text-secondary)]">
                {t.contact.emailLabel}
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                {...register("email", { required: true })}
                aria-invalid={!!errors.email}
                className={fieldClass(!!errors.email)}
                placeholder={t.contact.emailPlaceholder}
              />
            </div>

            <div className="contact-field">
              <label htmlFor="message" className="mb-2 block text-sm font-medium text-[var(--color-text-secondary)]">
                {t.contact.messageLabel}
              </label>
              <textarea
                id="message"
                {...register("message", { required: true })}
                aria-invalid={!!errors.message}
                rows={5}
                className={`${fieldClass(!!errors.message)} min-h-[140px] resize-none`}
                placeholder={t.contact.messagePlaceholder}
              />
            </div>

            <div className="flex justify-end pt-3">
              <button
                ref={sendRef}
                type="submit"
                disabled={isSubmitting}
                data-sending={isSubmitting}
                className="send group inline-flex h-14 items-center justify-center gap-2.5 rounded-full px-7 font-semibold disabled:cursor-progress"
              >
                <span ref={planeRef} className="send-plane inline-flex">
                  <SendIcon className="transition-[translate] duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
                </span>
                {/* Both labels hold their space: the outline is drawn to size. */}
                <span className="grid *:[grid-area:1/1]">
                  <span className={isSubmitting ? "invisible" : ""}>{t.contact.send}</span>
                  <span className={isSubmitting ? "" : "invisible"}>{t.contact.sending}</span>
                </span>
              </button>
            </div>
          </form>

          {/* Contact Information */}
          <div className="contact-info w-full space-y-4 md:mt-8 md:w-1/2">
            {contactInfo.map((contact) => (
              <a
                key={contact.href}
                href={contact.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group glass flex items-center gap-4 rounded-xl p-4 transition-[translate,border-color,background-color] duration-300 hover:translate-x-2 hover:border-[#1ae66b] hover:bg-[var(--color-bg-tertiary)] rtl:hover:-translate-x-2"
              >
                <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl border border-[var(--color-border)] text-[var(--color-thread)] transition-colors duration-300 group-hover:border-[var(--color-thread)] group-hover:bg-[var(--color-thread)] group-hover:text-black">
                  {contact.icon}
                </div>
                <div className="min-w-0">
                  <p className="text-sm text-[var(--color-text-secondary)]">{contact.label}</p>
                  <p className="truncate font-medium text-[var(--color-text-primary)]">{contact.value}</p>
                </div>
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* Scroll to Top Button */}
      <div className="relative z-10 mt-24 flex justify-start px-6">
        <button
          onClick={() => scrollToSection("#home")}
          className="group flex h-14 w-14 items-center justify-center rounded-full border border-[var(--color-thread)] text-[var(--color-thread)] transition-colors duration-300 hover:bg-[var(--color-thread)] hover:text-black"
          aria-label="Scroll to top"
        >
          <KeyboardArrowUpIcon
            className="transition-transform duration-300 group-hover:-translate-y-1"
            sx={{ fontSize: 28 }}
          />
        </button>
      </div>
    </section>
  );
};

/**
 * Once around a pill-shaped outline, starting on the top edge at its far end
 * and heading back along it, which is how the line arrives.
 */
function pill(x: number, y: number, w: number, h: number) {
  const r = h / 2;
  const flat = w - h;
  const cap = Math.PI * r;
  const total = 2 * (flat + cap);
  return (u: number): [number, number] => {
    let d = u * total;
    if (d <= flat) return [x + r + flat - d, y];
    d -= flat;
    if (d <= cap) return [x + r - Math.sin(d / r) * r, y + r - Math.cos(d / r) * r];
    d -= cap;
    if (d <= flat) return [x + r + d, y + h];
    d -= flat;
    return [x + r + flat + Math.sin(d / r) * r, y + r + Math.cos(d / r) * r];
  };
}

export default Contact;
