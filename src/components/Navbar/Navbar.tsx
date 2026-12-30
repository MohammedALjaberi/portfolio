import React, { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import MenuIcon from "@mui/icons-material/Menu";
import CloseIcon from "@mui/icons-material/Close";
import LightModeIcon from "@mui/icons-material/LightMode";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import MusicNoteIcon from "@mui/icons-material/MusicNote";
import MusicOffIcon from "@mui/icons-material/MusicOff";
import usePortfolioStore from "../../store/usePortfolioStore";
import { TRANS } from "../../constants/translations";
import { gsap, ScrollTrigger } from "../../motion/gsap";
import { onHit } from "../../motion/pulse";
import { keepPlace, scrollPosition, scrollToSection, sectionExtents } from "../../motion/scroll";
import { transitionView } from "../../motion/viewTransition";
import { hasMusic, startMusic, stopMusic } from "../../music/sound";

/** The Arabic font is only downloaded once something needs it; fetch it early. */
const loadArabic = () =>
  Promise.all([400, 500, 600, 700].map((weight) => document.fonts.load(`${weight} 1em TheYearofHandicrafts`, "خط")));

const Navbar = () => {
  // Use global store
  const {
    isScrolled,
    isMobileMenuOpen,
    isMusicOn,
    activeSection,
    theme,
    language,
    toggleMobileMenu,
    setIsMobileMenuOpen,
    setActiveSection,
    toggleTheme,
    toggleLanguage,
  } = usePortfolioStore();

  const t = TRANS[language];

  const edgesRef = useRef<{ start?: number; end?: number }>({});
  const placedFor = useRef("");
  // While gliding to a section, the ones passing by shouldn't light up
  const glidingRef = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);
  const pillRef = useRef<HTMLLIElement>(null);
  const faceRef = useRef<HTMLSpanElement>(null);

  // Navigation links configuration (dynamic based on lang)
  const navLinks = [
    { href: "#home", label: t.nav.home },
    { href: "#about", label: t.nav.about },
    { href: "#skills", label: t.nav.skills },
    { href: "#projects", label: t.nav.projects },
    { href: "#experience", label: t.nav.experience },
    { href: "#contact", label: t.nav.contact },
  ];

  // Follow the scroll: which section is being read, and whether we left the top.
  // Positions are measured once per layout, so scrolling costs no layout work.
  useEffect(() => {
    let sections: { id: string; top: number }[] = [];
    let end = 0;
    let last = -1;
    const measure = () => {
      sections = sectionExtents().map(({ section, top }) => ({ id: section.id, top }));
      end = ScrollTrigger.maxScroll(window);
      last = -1;
    };
    const follow = () => {
      const y = scrollPosition();
      if (Math.abs(y - last) < 1) return;
      last = y;

      const { isScrolled, activeSection, setIsScrolled, setActiveSection } = usePortfolioStore.getState();
      if (isScrolled !== y > 50) setIsScrolled(y > 50);
      if (glidingRef.current || !sections.length) return;

      const atEnd = y >= end - 100;
      const line = y + window.innerHeight * 0.35;
      const current = sections.filter(({ top }) => atEnd || top <= line).pop();
      const href = `#${current?.id ?? "home"}`;
      if (href !== activeSection) setActiveSection(href);
    };
    measure();
    ScrollTrigger.addEventListener("refresh", measure);
    gsap.ticker.add(follow);
    return () => {
      ScrollTrigger.removeEventListener("refresh", measure);
      gsap.ticker.remove(follow);
    };
  }, []);

  // Nods along to music.
  useEffect(() => {
    let side = 1;
    return onHit(({ power }) => {
      if (power < 0.3) return;
      side = -side;
      gsap.fromTo(
        faceRef.current,
        { y: 5 * power, rotation: 11 * power * side },
        { y: 0, rotation: 0, duration: 0.6, ease: "elastic.out(1, 0.45)", overwrite: true },
      );
    });
  }, []);

  // The pill behind the active link. Its leading edge moves faster than its
  // trailing edge, so it stretches towards the link and then snaps together.
  useLayoutEffect(() => {
    const list = listRef.current!;
    const pill = pillRef.current!;
    const edges = edgesRef.current;
    const target = () => {
      const link = list.querySelector<HTMLElement>("[aria-current]");
      return link && { start: link.offsetLeft, end: list.offsetWidth - link.offsetLeft - link.offsetWidth };
    };
    const paint = () => {
      pill.style.clipPath = `inset(0 ${edges.end}px 0 ${edges.start}px round 99px)`;
    };
    const jump = () => {
      const to = target();
      if (!to) return;
      gsap.killTweensOf(edges);
      Object.assign(edges, to);
      paint();
    };

    const to = target();
    if (placedFor.current !== language) {
      placedFor.current = language;
      jump();
    } else if (to && edges.start !== undefined) {
      const forward = to.start > edges.start;
      const lead = { duration: 0.32, ease: "power3.out" };
      const trail = { duration: 0.62, ease: "power3.out" };
      gsap.to(edges, { start: to.start, ...(forward ? trail : lead), onUpdate: paint, overwrite: false });
      gsap.to(edges, { end: to.end, ...(forward ? lead : trail), onUpdate: paint, overwrite: false });
    }
    // Fonts, language and breakpoints change the links' sizes.
    const resized = new ResizeObserver(() => {
      if (edges.start === undefined || !gsap.isTweening(edges)) jump();
    });
    resized.observe(list);
    return () => {
      resized.disconnect();
      gsap.killTweensOf(edges);
    };
  }, [activeSection, language]);

  // Handle smooth scroll to section
  const handleNavClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
      e.preventDefault();
      // Set active section immediately for instant feedback
      setActiveSection(href);
      setIsMobileMenuOpen(false);
      glidingRef.current = true;
      scrollToSection(href, () => {
        glidingRef.current = false;
      });
    },
    [setActiveSection, setIsMobileMenuOpen],
  );

  const switchLanguage = async (e: React.MouseEvent<HTMLButtonElement>) => {
    const button = e.currentTarget;
    // Usually already here from hovering; never keep anyone waiting for it.
    if (language === "en") await Promise.race([loadArabic(), new Promise((done) => setTimeout(done, 500))]);
    transitionView("language", () => keepPlace(() => flushSync(toggleLanguage)), button);
  };

  return (
    <>
      <nav
        className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 transition-all duration-300 transform
          ${isScrolled ? "scale-[0.98] opacity-100" : "scale-100 opacity-100"}
        `}
        style={{ width: "max-content", maxWidth: "90vw" }}
      >
        <div
          className={`
          flex items-center justify-between gap-4 lg:gap-8 px-4 lg:px-6 py-3 rounded-full 
          bg-[var(--color-bg-secondary)] border border-[var(--color-border)]
          shadow-lg shadow-[rgba(0,0,0,0.1)] transition-all duration-300
        `}
        >
          {/* Logo */}
          <a
            href="#home"
            className="flex items-center justify-center p-1"
            onClick={(e) => handleNavClick(e, "#home")}
          >
            <span ref={faceRef} className="block">
              <img
                src="/assets/images/memoji-nav.png"
                alt="MA"
                className="w-10 h-10 object-contain hover:scale-110 transition-transform duration-300"
              />
            </span>
          </a>

          {/* Desktop Navigation Links */}
          <ul ref={listRef} className="relative hidden md:flex items-center gap-1 list-none">
            <li
              ref={pillRef}
              aria-hidden="true"
              className="absolute inset-0 bg-[var(--color-border)]"
              style={{ clipPath: "inset(0 100% 0 0)" }}
            />
            {navLinks.map((link) => {
              const active = activeSection === link.href;
              return (
                <li key={link.href}>
                  <a
                    href={link.href}
                    aria-current={active ? "true" : undefined}
                    className={`relative block px-3 lg:px-4 py-2 text-sm font-medium rounded-full transition-colors duration-300 whitespace-nowrap ${
                      active
                        ? "text-[var(--color-text-primary)]"
                        : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    }`}
                    onClick={(e) => handleNavClick(e, link.href)}
                  >
                    {link.label}
                  </a>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center gap-1 sm:gap-2">
            {/* Music */}
            {hasMusic && (
              <button
                onClick={isMusicOn ? stopMusic : startMusic}
                className={`p-2 rounded-full hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-tertiary)] transition-colors ${
                  isMusicOn ? "text-[var(--color-accent-secondary)]" : "text-[var(--color-text-secondary)]"
                }`}
                aria-label={isMusicOn ? t.music.stop : t.music.play}
              >
                {isMusicOn ? <MusicOffIcon /> : <MusicNoteIcon />}
              </button>
            )}

            {/* Language Toggle */}
            <button
              onClick={switchLanguage}
              onPointerEnter={loadArabic}
              className="p-2 rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-tertiary)] transition-colors font-bold text-xs w-9 h-9 flex items-center justify-center"
              aria-label="Toggle language"
            >
              {language === "en" ? "ع" : "EN"}
            </button>

            {/* Theme Toggle */}
            <button
              onClick={(e) => transitionView("theme", () => flushSync(toggleTheme), e.currentTarget)}
              className="p-2 rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-tertiary)] transition-colors"
              aria-label="Toggle theme"
            >
              {theme === "dark" ? <LightModeIcon /> : <DarkModeIcon />}
            </button>

            {/* Mobile Menu Button */}
            <button
              className="md:hidden p-1 text-[var(--color-text-primary)]"
              onClick={toggleMobileMenu}
              aria-label="Toggle navigation menu"
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-menu"
            >
              {isMobileMenuOpen ? <CloseIcon /> : <MenuIcon />}
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Navigation Menu Dropdown */}
      <div
        id="mobile-menu"
        className="mobile-menu fixed top-26 left-1/2 w-[90vw] max-w-[350px] z-40 md:hidden"
        data-open={isMobileMenuOpen}
        inert={!isMobileMenuOpen}
      >
        <div className="bg-[var(--color-bg-secondary)] p-4 rounded-2xl border border-[var(--color-border)] shadow-2xl">
          <ul className="flex flex-col gap-2 list-none">
            {navLinks.map((link, i) => (
              <li key={link.href} style={{ "--i": i } as React.CSSProperties}>
                <a
                  href={link.href}
                  aria-current={activeSection === link.href ? "true" : undefined}
                  className={`block px-4 py-3 text-center rounded-xl transition-colors ${
                    activeSection === link.href
                      ? "text-[var(--color-text-primary)] bg-[var(--color-border)]"
                      : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-tertiary)]"
                  }`}
                  onClick={(e) => handleNavClick(e, link.href)}
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
};

export default Navbar;
