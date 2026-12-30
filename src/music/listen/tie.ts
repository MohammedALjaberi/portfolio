/**
 * Ties two clocks together: the one sound is recorded on, and the one of the
 * player it comes from. All there is to go on are readings of both at once,
 * [recorder, player], taken every now and then while it plays.
 */
import { after } from "../score";

export type Reading = [number, number];

/** Seconds the clocks don't drift apart by themselves: the player was paused or moved. */
const MOVED = 0.12;

/** Player time for a recorder time, or null if it wasn't playing then. */
export function tie(readings: Reading[]) {
  // While it simply plays, the two stay the same distance apart, however long
  // nobody looked. (A window behind another one gets to look only rarely.)
  const stretches: { at: number[]; apart: number[] }[] = [];
  let usual = NaN;
  for (const [recorded, time] of readings) {
    const apart = time - recorded;
    if (!(Math.abs(apart - usual) < MOVED)) {
      stretches.push({ at: [], apart: [] });
      usual = apart;
    }
    usual += 0.1 * (apart - usual);
    const stretch = stretches[stretches.length - 1];
    stretch.at.push(recorded);
    stretch.apart.push(apart);
  }
  return (recorded: number) => {
    const stretch = stretches.find(({ at }) => at[0] <= recorded && recorded <= at[at.length - 1]);
    if (!stretch) return null;
    const i = after(stretch.at, recorded);
    const near = stretch.apart.slice(Math.max(0, i - 15), i + 15).sort((a, b) => a - b);
    return recorded + near[near.length >> 1];
  };
}
