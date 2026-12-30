import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const MUSIC = new URL("./src/music/", import.meta.url);
const SCORE = fileURLToPath(new URL("score.json", MUSIC));

/**
 * Lets the page save what it has learned about a song (see src/music/listen).
 * Part of the dev server only: it writes that one file, for that one page.
 */
const saveScore = (): Plugin => ({
  name: "save-score",
  apply: "serve",
  configureServer(server) {
    server.middlewares.use("/__score", async (req, res) => {
      const reply = (status: number, text: string) => {
        res.statusCode = status;
        res.end(text);
      };
      const { origin, host } = req.headers;
      if (req.method !== "POST" || !origin || new URL(origin).host !== host) return reply(403, "Not from here");
      let body = "";
      for await (const part of req) {
        body += part;
        if (body.length > 300_000) return reply(413, "Too long for a score");
      }
      try {
        const text = formatScore(JSON.parse(body));
        await writeFile(SCORE, text);
        reply(200, "Saved");
      } catch (error) {
        reply(400, String(error));
      }
    });
  },
  // The page already has it, and reloading would stop the music.
  handleHotUpdate: ({ file }) => (file === SCORE ? [] : undefined),
});

/** Checks every field, and writes one per line so that it can be read and edited. */
function formatScore(score: Record<string, unknown>) {
  const isNumber = (v: unknown) => typeof v === "number" && Number.isFinite(v);
  const listOf = (check: (v: unknown) => boolean) => (v: unknown) => Array.isArray(v) && v.every(check);
  const fields: Record<string, (v: unknown) => boolean> = {
    size: isNumber,
    duration: isNumber,
    drop: (v) => v === null || isNumber(v),
    energy: listOf(isNumber),
    beats: listOf(isNumber),
    hits: listOf((hit) => Array.isArray(hit) && hit.length === 3 && hit.every(isNumber)),
  };
  const lines = Object.entries(fields).map(([name, isValid]) => {
    if (!isValid(score[name])) throw new Error(`"${name}" doesn't look right`);
    return `  ${JSON.stringify(name)}: ${JSON.stringify(score[name])}`;
  });
  return `{\n${lines.join(",\n")}\n}\n`;
}

/** With a song that the page doesn't know yet, visitors would get the wrong show. */
const checkScore = (): Plugin => ({
  name: "check-score",
  apply: "build",
  async buildStart() {
    const song = (await readdir(MUSIC)).find((name) => /^song\.(mp3|m4a)$/.test(name));
    if (!song) return;
    const { size } = await stat(new URL(song, MUSIC));
    if (size === JSON.parse(await readFile(SCORE, "utf8")).size) return;
    this.error(`The page doesn't know src/music/${song} yet. Run "npm run dev" and press "Play with music" once.`);
  },
});

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), saveScore(), checkScore()],
});
