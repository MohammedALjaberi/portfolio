/**
 * The programme: the places the song should pass, in order, and how long it may
 * spend on each. It is read off the page as it is laid out right now, so a new
 * project, a new technology or a smaller screen changes the programme by itself.
 */
import { line, type Thread } from "../motion/thread";
import type { Stop } from "./arrange";

interface Place {
  /** How much of this stretch of line has been drawn when we get there. */
  at: number;
  /** Seconds to get there, on top of the time it takes to scroll. */
  takes: number;
  /** Seconds to stay and look. */
  rest?: number;
  entrance?: Stop["entrance"];
}

const PLACES: Record<string, (thread: Thread) => Place[]> = {
  home: ({ length }) => [{ at: length, takes: 3 }],
  about: ({ marks, length }) => [
    { at: marks.catch, takes: 1.5, entrance: 0.4 },
    { at: marks.released, takes: 7 },
    { at: length, takes: 1 },
  ],
  // One bead per accent.
  skills: ({ marks, length }) => [
    ...series(marks, "bead").map((at, i): Place => (i ? { at, takes: 0.5 } : { at, takes: 1, entrance: 0.4 })),
    { at: length, takes: 2 },
  ],
  // The line takes off sideways; every drawing is finished on an accent.
  projects: ({ marks, length }) => [
    ...series(marks, "in").flatMap((at, i): Place[] => [
      { at, takes: 1, entrance: i ? 0.8 : 1 },
      { at: marks[`out${i}`], takes: 2.5, rest: 3 },
    ]),
    { at: length, takes: 1 },
  ],
  experience: ({ marks, length }) => [
    { at: marks.start0, takes: 1, entrance: 0.7 },
    ...series(marks, "arch0.").map((at) => ({ at, takes: 3 })),
    { at: length, takes: 1.5 },
  ],
  contact: ({ marks, length }) => [
    { at: marks.button, takes: 2 },
    { at: length, takes: 2 },
  ],
};

/** Seconds per screenful of scrolling. */
const TRAVEL = 1.6;
/** While resting the page still drifts by this much of a screen. */
const DRIFT = 0.045;

/** Null while the page is still loading its sections. */
export function programme(): Stop[] | null {
  if (!line.some(({ section }) => section.id === "contact")) return null;
  const screen = window.innerHeight;
  const stops: Stop[] = [{ y: 0, takes: 0 }];
  for (const thread of line) {
    if (!thread.guide) continue;
    for (const { at, takes, rest, entrance } of PLACES[thread.section.id]?.(thread) ?? []) {
      const last = stops[stops.length - 1].y;
      const y = Math.max(last, thread.scrollAt(at));
      stops.push({ y, takes: takes + (TRAVEL * (y - last)) / screen, entrance });
      if (rest) stops.push({ y: y + DRIFT * screen, takes: rest });
    }
  }
  return stops;
}

/** marks.bead0, marks.bead1, … for as many as there are. */
function series(marks: Record<string, number>, name: string) {
  const out: number[] = [];
  while (marks[name + out.length] !== undefined) out.push(marks[name + out.length]);
  return out;
}
