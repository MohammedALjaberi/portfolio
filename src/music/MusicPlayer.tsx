/**
 * The video that everything on the page is moving to. YouTube asks for it to
 * stay visible with nothing on top, so it gets a place of its own: a small card
 * framed by the same green line, which closes around it as the song goes by.
 */
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import CloseIcon from "@mui/icons-material/Close";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import usePortfolioStore from "../store/usePortfolioStore";
import { TRANS } from "../constants/translations";
import { gsap } from "../motion/gsap";
import { prefersStill } from "../motion/scroll";
import { readScore, type Score } from "./score";
import { startShow, type Show, type ShowState } from "./show";
import data from "./score.json";

/** Seconds the card stays after the song has ended. */
const ENCORE = 2.5;

/** Teaches the page a new song, on the developer's machine. Not part of the site. */
const ListenOnce = import.meta.env.DEV ? lazy(() => import("./listen/ListenOnce")) : null;

/** Sections with the least going on in the first bottom corner, in reading direction; elsewhere it's the other one. */
const SITS_AT_START = ["#home", "#contact"];

const MusicPlayer = () => {
  const language = usePortfolioStore((state) => state.language);
  const section = usePortfolioStore((state) => state.activeSection);
  const setMusicOn = usePortfolioStore((state) => state.setMusicOn);
  const t = TRANS[language].music;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<SVGRectElement>(null);
  const movedAt = useRef(0);
  const [show, setShow] = useState<Show>();
  const [state, setState] = useState<ShowState>("loading");
  const [leads, setLeads] = useState(true);
  /** The section in which the card had to make way for the pen. */
  const [dodging, setDodging] = useState<string | null>(null);
  const atStart = SITS_AT_START.includes(section) !== (dodging === section);
  const [score, setScore] = useState(data as Score);
  const [teaching, setTeaching] = useState(ListenOnce !== null && score.heard < score.duration - 5);

  useEffect(() => {
    const show = startShow({
      song: readScore(score, !teaching),
      autoplay: !teaching,
      stage: stageRef.current!,
      canvas: canvasRef.current!,
      onState: setState,
      onLead: setLeads,
      onFrame: (progress, punch) => {
        const style = lineRef.current!.style;
        style.strokeDashoffset = String(1 - progress);
        style.strokeWidth = String(4 + 5 * punch);
      },
      // Get out of the pen's way, but don't make a habit of it.
      onCollision: () => {
        if (gsap.ticker.time - movedAt.current < 3) return;
        movedAt.current = gsap.ticker.time;
        const { activeSection } = usePortfolioStore.getState();
        setDodging((now) => (now === activeSection ? null : activeSection));
      },
    });
    setShow(show);
    return show.close;
  }, [score, teaching]);

  useEffect(() => {
    movedAt.current = gsap.ticker.time;
  }, [section]);

  useEffect(() => {
    if (state !== "over" || teaching) return;
    const exit = gsap.delayedCall(ENCORE, () => setMusicOn(false));
    return () => void exit.kill();
  }, [state, teaching, setMusicOn]);

  return (
    <>
      <canvas ref={canvasRef} className="music-impact" aria-hidden="true" />

      <aside aria-label={t.label} className="music-card" data-music data-seat={atStart ? "start" : "end"}>
        <div className="music-frame">
          <svg aria-hidden="true">
            <rect ref={lineRef} pathLength="1" rx="17" />
          </svg>
          <div ref={stageRef} className="music-stage" />
        </div>

        <div className="flex items-start gap-2 px-2.5 pb-1 pt-1.5">
          <div className="min-w-0 flex-1">
            <p dir="ltr" className="truncate text-[13px] font-semibold rtl:text-right">
              {score.title}
            </p>
            <p dir="ltr" className="truncate text-xs text-[var(--color-text-secondary)] rtl:text-right">
              {score.artist}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMusicOn(false)}
            aria-label={t.stop}
            className="-me-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text-primary)]"
          >
            <CloseIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        <div className="px-2.5 pb-1.5 text-xs leading-snug text-[var(--color-text-secondary)]" aria-live="polite">
          {state === "failed" ? (
            <>
              {t.failed}{" "}
              <a
                href={`https://www.youtube.com/watch?v=${score.video}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--color-accent-secondary)] underline"
              >
                {t.watch}
              </a>
            </>
          ) : teaching && ListenOnce && show ? (
            <Suspense fallback={null}>
              <ListenOnce
                show={show}
                state={state}
                score={score}
                onLearned={(learned) => {
                  setScore(learned);
                  setTeaching(false);
                }}
                onSkip={() => setTeaching(false)}
              />
            </Suspense>
          ) : state === "waiting" ? (
            t.waiting
          ) : prefersStill() ? null : leads ? (
            t.hint
          ) : (
            <button
              type="button"
              onClick={() => show?.follow()}
              className="flex w-full items-center justify-center gap-1 rounded-full bg-[var(--color-thread)] py-1.5 pe-3 ps-2 text-[13px] font-semibold text-black"
            >
              <PlayArrowRoundedIcon sx={{ fontSize: 18 }} className="rtl:-scale-x-100" />
              {t.follow}
            </button>
          )}
        </div>
      </aside>
    </>
  );
};

export default MusicPlayer;
