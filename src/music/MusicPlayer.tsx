/**
 * The controls: play and pause, stop, and the song as a line of its own. It is
 * drawn like the one on the page, as thick as the song is loud, with a diamond
 * where it breaks loose. Dragging along it takes the page along.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import CloseIcon from "@mui/icons-material/Close";
import PauseRoundedIcon from "@mui/icons-material/PauseRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import usePortfolioStore from "../store/usePortfolioStore";
import { TRANS } from "../constants/translations";
import { gsap } from "../motion/gsap";
import { prefersStill } from "../motion/scroll";
import { credits } from "./credits";
import { readScore, type Score, type Song } from "./score";
import { startShow, type Show, type ShowState } from "./show";
import { stopMusic } from "./sound";
import data from "./score.json";

/** Seconds the controls stay after the song has ended. */
const ENCORE = 2.5;
/** Seconds into the song during which the visitor is told how to take over. */
const HINT = 8;

/** Teaches the page a new song, on the developer's machine. Not part of the site. */
const Lesson = import.meta.env.DEV ? lazy(() => import("./listen/Lesson")) : null;

interface MusicPlayerProps {
  /** The song can't be played. */
  onFail: () => void;
}

const MusicPlayer = ({ onFail }: MusicPlayerProps) => {
  const [score, setScore] = useState(Lesson ? null : (data as Score));
  if (score) return <Controls score={score} onFail={onFail} />;
  return (
    Lesson && (
      <Suspense fallback={null}>
        <Lesson score={data as Score} onReady={setScore} />
      </Suspense>
    )
  );
};

const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

const Controls = ({ score, onFail }: MusicPlayerProps & { score: Score }) => {
  const language = usePortfolioStore((state) => state.language);
  const t = TRANS[language].music;
  const song = useMemo(() => readScore(score), [score]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const [show, setShow] = useState<Show>();
  const [state, setState] = useState<ShowState>("loading");
  const [leads, setLeads] = useState(true);
  const [time, setTime] = useState(0);

  useEffect(() => {
    const show = startShow({
      song,
      canvas: canvasRef.current!,
      onState: setState,
      onLead: setLeads,
      onFrame: (time, punch) => {
        const style = cardRef.current!.style;
        style.setProperty("--played", (time / song.duration).toFixed(4));
        style.setProperty("--punch", punch.toFixed(2));
        setTime(Math.floor(time));
      },
    });
    setShow(show);
    return show.close;
  }, [song]);

  useEffect(() => {
    if (state === "failed") return onFail();
    if (state !== "over") return;
    const exit = gsap.delayedCall(ENCORE, stopMusic);
    return () => void exit.kill();
  }, [state, onFail]);

  const isPaused = state === "paused" || state === "over";
  const readerLeads = !leads && !prefersStill() && state !== "over";
  return (
    <>
      <canvas ref={canvasRef} className="music-impact" aria-hidden="true" />

      <aside ref={cardRef} aria-label={t.label} className="music-card" data-music>
        {/* Time runs from left to right on a player, in Arabic as well. */}
        <div dir="ltr" className="flex items-center gap-3 py-2.5 pe-2 ps-3">
          <button
            type="button"
            onClick={() => show?.toggle()}
            aria-label={isPaused ? t.resume : t.pause}
            className="music-button"
            data-loading={state === "loading" || undefined}
          >
            {isPaused ? <PlayArrowRoundedIcon sx={{ fontSize: 28 }} /> : <PauseRoundedIcon sx={{ fontSize: 28 }} />}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-1">
              <div className="min-w-0 flex-1 leading-tight">
                <div className="flex h-6 items-center text-[13px] font-semibold" aria-live="polite">
                  {readerLeads ? (
                    <button
                      type="button"
                      onClick={() => show?.follow()}
                      className="h-6 rounded-full border border-[var(--color-border)] px-3 transition-colors hover:border-[var(--color-thread)]"
                    >
                      {t.follow}
                    </button>
                  ) : (
                    <p className="truncate">{time < HINT && !prefersStill() ? <bdi>{t.hint}</bdi> : credits.title}</p>
                  )}
                </div>
                <Credit />
              </div>
              <button
                type="button"
                onClick={stopMusic}
                aria-label={t.stop}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text-primary)]"
              >
                <CloseIcon sx={{ fontSize: 18 }} />
              </button>
            </div>

            <div className="flex items-center gap-2 pe-2">
              <div className="song-line">
                <SongLine song={song} />
                <input
                  type="range"
                  min={0}
                  max={Math.floor(song.duration)}
                  value={time}
                  onChange={(event) => {
                    const time = Number(event.target.value);
                    setTime(time);
                    show?.seek(time);
                  }}
                  aria-label={t.seek}
                  aria-valuetext={`${minutes(time)} / ${minutes(song.duration)}`}
                />
              </div>
              <span className="w-7 shrink-0 text-end text-[11px] tabular-nums text-[var(--color-text-secondary)]">
                {minutes(time)}
              </span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

/** Always in sight while the song plays: that is what its license asks for. */
const Credit = () => {
  const link = "underline decoration-[var(--color-border)] underline-offset-2 transition-colors hover:text-[var(--color-text-primary)] hover:decoration-[var(--color-thread)]";
  return (
    <p className="flex gap-1 text-xs text-[var(--color-text-secondary)]">
      <a href={credits.page} target="_blank" rel="noopener noreferrer" className={`truncate ${link}`}>
        {credits.artist}
      </a>
      ·
      <a href={credits.licensePage} target="_blank" rel="license noopener noreferrer" className={`shrink-0 ${link}`}>
        {credits.license}
      </a>
    </p>
  );
};

/** Points along the line. */
const POINTS = 90;

const SongLine = ({ song }: { song: Song }) => {
  const shape = useMemo(() => {
    const loudness = Array.from({ length: POINTS + 1 }, (_, i) => {
      const around = Array.from({ length: 9 }, (_, k) => song.energyAt(((i + k / 8 - 0.5) / POINTS) * song.duration));
      return around.reduce((sum, energy) => sum + energy, 0) / around.length;
    });
    const edge = (side: 1 | -1) => loudness.map((energy, i) => `${i} ${(10 + side * (0.8 + 6.5 * energy ** 1.6)).toFixed(2)}`);
    return `M${edge(-1).join("L")}L${edge(1).reverse().join("L")}Z`;
  }, [song]);

  const line = (
    <svg viewBox={`0 0 ${POINTS} 20`} preserveAspectRatio="none">
      <path d={shape} />
    </svg>
  );
  return (
    <div aria-hidden="true">
      {line}
      <div className="played">{line}</div>
      {song.drop !== null && <i className="drop" style={{ left: `${(100 * song.drop) / song.duration}%` }} />}
      <i className="nib" />
    </div>
  );
};

export default MusicPlayer;
