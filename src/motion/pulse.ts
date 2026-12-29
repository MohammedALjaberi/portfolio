/**
 * Pulse: where the music touches the page.
 *
 * The show itself (src/music) is only downloaded when somebody presses play. It
 * keeps `music` up to date and calls `strike` on every accent in the song;
 * whatever wants to move with it reads the one and listens to the other. Until
 * then this is an empty list and a few zeros.
 */
export interface Hit {
  /** 0 barely there … 1 as hard as this song gets. */
  power: number;
  /** Register: 0 a low drum … 1 a cymbal, or the top of a voice. */
  tone: number;
  /** One of the two moments the whole page is built around. */
  moment?: "drop" | "finale";
}

export const music = {
  /** Sounding right now. */
  on: false,
  /** Moving the page as well, until the reader takes over. */
  leads: false,
  /** Loudness, 0…1. */
  energy: 0,
  /** Beats since the start; the fraction is the way through the current one. */
  beat: 0,
  /** 1 while there is a video at the bottom of the window that needs the room. */
  lift: 0,
};

const listeners = new Set<(hit: Hit) => void>();

/** React to every accent in the song. Returns a cleanup. */
export function onHit(react: (hit: Hit) => void) {
  listeners.add(react);
  return () => void listeners.delete(react);
}

export const strike = (hit: Hit) => listeners.forEach((react) => react(hit));
