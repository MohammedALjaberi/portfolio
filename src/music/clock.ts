/**
 * The song's own time, without the jitter of asking a player in another frame
 * for it. It runs freely and leans towards what the player reports; when the two
 * are far apart, somebody has moved the playhead.
 */
export function songClock() {
  const clock = {
    time: 0,
    /** Move on by one frame. True if the song is suddenly somewhere else. */
    follow(reported: number, elapsed: number) {
      clock.time += elapsed;
      const off = reported - clock.time;
      if (Math.abs(off) > 0.25) {
        clock.time = reported;
        return true;
      }
      clock.time += off * (1 - Math.exp(-elapsed / 0.3));
      return false;
    },
  };
  return clock;
}
