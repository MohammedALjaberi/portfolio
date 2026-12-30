/**
 * Comes before the controls, on the developer's machine only: makes sure that the
 * page knows the song. It learns a new one by itself, once.
 */
import { useEffect, useState } from "react";
import CloseIcon from "@mui/icons-material/Close";
import type { Score } from "../score";
import { songFile, sound, startMusic, stopMusic } from "../sound";
import { learn, save } from "./learn";

interface LessonProps {
  /** What the page knows so far. */
  score: Score;
  onReady: (score: Score) => void;
}

const MISSING = "There is no song yet. Put it into the folder src/music and name it song.mp3 or song.m4a.";

const read = async (url: string) => (await fetch(url)).arrayBuffer();

/** Reads the file until it stops growing: it may still be on its way into the folder. */
async function readWhole(url: string) {
  for (let size = -1; ; ) {
    const file = await read(url);
    if (file.byteLength === size) return file;
    size = file.byteLength;
    await new Promise((done) => setTimeout(done, 400));
  }
}

const Lesson = ({ score, onReady }: LessonProps) => {
  const [news, setNews] = useState(songFile ? "" : MISSING);

  useEffect(() => {
    if (!songFile) return;
    let left = false;
    const prepare = async (url: string) => {
      const { byteLength } = await read(url);
      if (left) return;
      if (byteLength === score.size) return onReady(score);
      sound.pause();
      setNews("Learning the song. This takes a few seconds, and only happens once.");
      const learned = await learn(await readWhole(url));
      if (left) return;
      await save(learned);
      startMusic();
      onReady(learned);
    };
    prepare(songFile).catch((error: Error) => !left && setNews(`That didn't work. ${error.message}`));
    return () => {
      left = true;
    };
  }, [score, onReady]);

  if (!news) return null;
  return (
    <aside dir="ltr" lang="en" className="music-card flex items-start gap-2 p-4 pe-2 text-[13px] leading-snug" data-music>
      <p className="flex-1" aria-live="polite">
        {news}
      </p>
      <button
        type="button"
        onClick={stopMusic}
        aria-label="Close"
        className="-mt-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--color-text-secondary)]"
      >
        <CloseIcon sx={{ fontSize: 18 }} />
      </button>
    </aside>
  );
};

export default Lesson;
