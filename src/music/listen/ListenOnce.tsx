/**
 * Shown instead of the usual hint while the page doesn't know the whole song.
 * Only exists on the developer's machine: visitors get the finished score.
 */
import { useEffect, useRef, useState } from "react";
import { ENERGY_RATE, type Score } from "../score";
import type { Show, ShowState } from "../show";
import { follow, live, openEars, save, tapBaton, type Ears } from "./listen";

interface ListenOnceProps {
  show: Show;
  state: ShowState;
  score: Score;
  onLearned: (score: Score) => void;
  onSkip: () => void;
}

const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** "1:57–2:22 and 2:38–2:53": what nobody has listened to yet. */
function unheard({ energy, duration }: Score) {
  const size = duration * ENERGY_RATE;
  const gaps: string[] = [];
  for (let from = 0; from < size; from++) {
    let to = from;
    while (to < size && (energy[to] ?? -1) < 0) to++;
    if (to - from > ENERGY_RATE) gaps.push(`${minutes(from / ENERGY_RATE)}–${minutes(to / ENERGY_RATE)}`);
    from = to;
  }
  return gaps.join(" and ");
}

const primary = "mt-2 w-full rounded-full bg-[var(--color-thread)] px-3 py-1.5 text-[13px] font-semibold text-black disabled:opacity-50";
const secondary = "mt-1 w-full rounded-full px-3 py-1 font-medium underline-offset-2 hover:underline";

const ListenOnce = ({ show, state, score, onLearned, onSkip }: ListenOnceProps) => {
  const [step, setStep] = useState<"idle" | "tuning" | "listening" | "learned">("idle");
  const [problem, setProblem] = useState("");
  const [time, setTime] = useState(0);
  /** The most complete score so far, and what came of the last lesson. */
  const [best, setBest] = useState(score);
  const [result, setResult] = useState<Score>();
  const ears = useRef<Ears>(null);
  const lesson = useRef<ReturnType<typeof follow>>(null);
  const playing = useRef(false);

  useEffect(() => {
    playing.current = state === "playing";
  }, [state]);

  const stop = () => {
    lesson.current?.stop();
    ears.current?.close();
    lesson.current = ears.current = null;
  };
  useEffect(() => stop, []);

  const start = async () => {
    setProblem("");
    setTime(0);
    try {
      ears.current = await openEars();
      setStep("tuning");
      const lag = await tapBaton(ears.current);
      show.player.loud();
      lesson.current = follow({ ears: ears.current, player: show.player, score, lag, isPlaying: () => playing.current });
      live(ears.current, show.live);
      show.begin();
      setStep("listening");
    } catch (error) {
      stop();
      setStep("idle");
      const declined = error instanceof DOMException && error.name === "NotAllowedError";
      setProblem(declined ? "It wasn't given permission to listen." : String((error as Error).message));
    }
  };

  useEffect(() => {
    if (step !== "listening") return;
    const count = setInterval(() => setTime(show.player.time()), 500);
    return () => clearInterval(count);
  }, [step, show]);

  // The song is over: work out what was heard, and keep it.
  useEffect(() => {
    if (step !== "listening" || state !== "over" || !lesson.current) return;
    const result = lesson.current.finish();
    stop();
    setResult(result);
    setStep("learned");
    if (result.heard < best.heard - 1) return;
    setBest(result);
    save(result).catch((error: Error) => setProblem(error.message));
  }, [step, state, best]);

  const whole = minutes(score.duration);
  const missed = result && unheard(result);
  return (
    <div dir="ltr" lang="en">
      {problem && <p className="mb-1 font-medium text-red-500">{problem}</p>}
      {step === "idle" && (
        <>
          <p>
            Only you see this.{" "}
            {best.heard
              ? `The page doesn't know ${unheard(best)} yet. Let it listen to the whole song once more.`
              : "The page doesn't know this song yet. Let it listen once."}
          </p>
          <button type="button" onClick={start} disabled={state === "loading"} className={primary}>
            Let it listen ({whole})
          </button>
          <button type="button" onClick={onSkip} className={secondary}>
            Just play
          </button>
        </>
      )}
      {step === "tuning" && <p>Tuning in…</p>}
      {step === "listening" && (
        <p>
          Listening, {minutes(time)} of {whole}. Keep this tab in front until the end, and don't skip.
        </p>
      )}
      {step === "learned" && result && (
        <>
          <p>
            {missed
              ? `It didn't hear ${missed}. ${result === best ? "It will guess there." : "It knew more before, so that was kept."}`
              : `It knows the whole song now, with ${result.hits.length} accents.`}
          </p>
          <button type="button" onClick={() => (best === score ? onSkip() : onLearned(best))} className={primary}>
            Play it
          </button>
          {missed && (
            <button type="button" onClick={start} className={secondary}>
              Listen again
            </button>
          )}
        </>
      )}
    </div>
  );
};

export default ListenOnce;
