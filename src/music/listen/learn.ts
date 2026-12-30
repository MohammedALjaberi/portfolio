/**
 * Learning a song, so that the page can perform it ever after: the file is
 * listened to from start to finish, which takes a few seconds. Only while
 * developing. Visitors get what came of it, score.json.
 */
import type { Score } from "../score";
import { hear } from "./hear";
import { measure, RATE } from "./measure";

export async function learn(file: ArrayBuffer): Promise<Score> {
  // Reading the sound empties the buffer.
  const size = file.byteLength;
  const audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(file);
  const [left, right] = [audio.getChannelData(0), audio.getChannelData(audio.numberOfChannels - 1)];
  const mono = left.map((sample, i) => (sample + right[i]) / 2);
  return { size, duration: Number(audio.duration.toFixed(2)), ...hear(measure(mono)) };
}

/** Hand the score to the dev server, which writes src/music/score.json. */
export async function save(score: Score) {
  const response = await fetch("/__score", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(score),
  });
  if (!response.ok) throw new Error(`The score could not be saved: ${await response.text()}`);
}
